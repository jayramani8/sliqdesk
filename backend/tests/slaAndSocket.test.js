const http = require('http');
const request = require('supertest');
const { io: ioClient } = require('socket.io-client');
const createApp = require('../src/app');
const Ticket = require('../src/models/Ticket');
const { processOverdueTickets } = require('../src/services/slaService');
const { initSocketServer, closeSocketServer } = require('../src/sockets/socketServer');
const { SOCKET_EVENTS } = require('../src/config/constants');

const app = createApp();

describe('SLA Worker & Real-Time Socket.IO Tenant Isolation', () => {
  test('marks high/urgent tickets overdue after deadline and is strictly idempotent', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      organizationName: 'Acme Corp',
      name: 'Alice Admin',
      email: 'alice@acme.com',
      password: 'Password123!',
    });
    const token = signup.body.data.token;

    // Create urgent ticket (gets slaDeadline) and low ticket (no slaDeadline)
    const urgentRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Production down', description: 'DB unreachable', priority: 'urgent' });
    const lowRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Typo in footer', description: 'Minor text issue', priority: 'low' });

    expect(urgentRes.body.data.slaDeadline).toBeTruthy();
    expect(lowRes.body.data.slaDeadline).toBeNull();

    // Simulate deadline having passed (as would happen across an API restart)
    const pastTime = new Date(Date.now() - 60 * 1000);
    await Ticket.updateOne({ _id: urgentRes.body.data.id }, { $set: { slaDeadline: pastTime } });

    const firstRun = await processOverdueTickets(new Date());
    expect(firstRun).toHaveLength(1);
    expect(firstRun[0].id).toBe(urgentRes.body.data.id);
    expect(firstRun[0].isOverdue).toBe(true);

    // Second run must be idempotent (zero duplicate alerts)
    const secondRun = await processOverdueTickets(new Date());
    expect(secondRun).toHaveLength(0);
  });

  test('concurrent SLA worker invocations do not produce duplicate overdue notifications', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      organizationName: 'Acme Corp',
      name: 'Alice Admin',
      email: 'alice@acme.com',
      password: 'Password123!',
    });
    const token = signup.body.data.token;

    const urgentRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Concurrent SLA test', description: 'Verify atomic claim', priority: 'urgent' });

    await Ticket.updateOne(
      { _id: urgentRes.body.data.id },
      { $set: { slaDeadline: new Date(Date.now() - 60 * 1000) } }
    );

    const [run1, run2] = await Promise.all([
      processOverdueTickets(new Date()),
      processOverdueTickets(new Date()),
    ]);

    expect(run1.length + run2.length).toBe(1);
  });

  test('does not mark ticket overdue if Admin or Agent commented within SLA', async () => {
    const signup = await request(app).post('/api/auth/signup').send({
      organizationName: 'Acme Corp',
      name: 'Alice Admin',
      email: 'alice@acme.com',
      password: 'Password123!',
    });
    const token = signup.body.data.token;

    const highRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Payment webhook delayed', description: 'Retries spiking', priority: 'high' });

    // Admin responds before SLA deadline
    const commentRes = await request(app)
      .post(`/api/tickets/${highRes.body.data.id}/comments`)
      .set('Authorization', `Bearer ${token}`)
      .send({ body: 'Acknowledged, investigating immediately.' });
    expect(commentRes.status).toBe(201);

    // Advance time past deadline -> ticket must NOT become overdue
    const futureTime = new Date(Date.now() + 60 * 60 * 1000);
    const overdue = await processOverdueTickets(futureTime);
    expect(overdue).toHaveLength(0);

    const dbTicket = await Ticket.findById(highRes.body.data.id).lean();
    expect(dbTicket.isOverdue).toBe(false);
    expect(dbTicket.slaMetAt).toBeTruthy();
  });

  test('Socket.IO authenticates clients and isolates events to organization rooms', async () => {
    const server = http.createServer(app);
    initSocketServer(server);
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const orgA = await request(app).post('/api/auth/signup').send({
      organizationName: 'Acme Corp',
      name: 'Alice Admin',
      email: 'alice@acme.com',
      password: 'Password123!',
    });
    const orgB = await request(app).post('/api/auth/signup').send({
      organizationName: 'Globex Inc',
      name: 'Greg Admin',
      email: 'greg@globex.com',
      password: 'Password123!',
    });

    // Unauthenticated socket must fail to connect
    await expect(
      new Promise((resolve, reject) => {
        const badClient = ioClient(baseUrl, { transports: ['websocket'] });
        badClient.on('connect', () => {
          badClient.disconnect();
          reject(new Error('Unauthenticated client should not connect'));
        });
        badClient.on('connect_error', (err) => {
          badClient.disconnect();
          resolve(err.message);
        });
      })
    ).resolves.toBeTruthy();

    const clientA = ioClient(baseUrl, {
      auth: { token: orgA.body.data.token },
      transports: ['websocket'],
    });
    const clientB = ioClient(baseUrl, {
      auth: { token: orgB.body.data.token },
      transports: ['websocket'],
    });

    await Promise.all([
      new Promise((resolve) => clientA.on('connect', resolve)),
      new Promise((resolve) => clientB.on('connect', resolve)),
    ]);

    const eventsA = [];
    const eventsB = [];
    clientA.on(SOCKET_EVENTS.TICKET_CREATED, (p) => eventsA.push(p));
    clientB.on(SOCKET_EVENTS.TICKET_CREATED, (p) => eventsB.push(p));
    clientA.on(SOCKET_EVENTS.TICKET_OVERDUE, (p) => eventsA.push(p));
    clientB.on(SOCKET_EVENTS.TICKET_OVERDUE, (p) => eventsB.push(p));

    // Create urgent ticket in Org A
    const created = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${orgA.body.data.token}`)
      .send({ title: 'Org A Urgent', description: 'Needs immediate attention', priority: 'urgent' });

    // Trigger SLA overdue for Org A ticket
    await Ticket.updateOne(
      { _id: created.body.data.id },
      { $set: { slaDeadline: new Date(Date.now() - 1000) } }
    );
    await processOverdueTickets(new Date());

    // Wait briefly for WebSocket delivery
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(eventsA.length).toBe(2);
    expect(eventsB.length).toBe(0);

    clientA.disconnect();
    clientB.disconnect();
    await closeSocketServer();
    await new Promise((resolve) => server.close(resolve));
  });
});
