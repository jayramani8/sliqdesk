const request = require('supertest');
const createApp = require('../src/app');
const User = require('../src/models/User');
const Ticket = require('../src/models/Ticket');

const app = createApp();

const signupOrg = async (orgName, name, email, password = 'Password123!') => {
  const res = await request(app).post('/api/auth/signup').send({
    organizationName: orgName,
    name,
    email,
    password,
  });
  return res;
};

describe('Authentication, RBAC & Organization Members', () => {
  test('signup creates organization, assigns first user as admin, and hashes password', async () => {
    const res = await signupOrg('Acme Corp', 'Alice Admin', 'alice@acme.com');

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.role).toBe('admin');
    expect(res.body.data.user.email).toBe('alice@acme.com');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.organization.name).toBe('Acme Corp');

    const dbUser = await User.findOne({ email: 'alice@acme.com' }).select('+passwordHash').lean();
    expect(dbUser.passwordHash).toBeDefined();
    expect(dbUser.passwordHash).not.toBe('Password123!');
  });

  test('login succeeds with valid credentials and fails with wrong password', async () => {
    await signupOrg('Acme Corp', 'Alice Admin', 'alice@acme.com');

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'alice@acme.com',
      password: 'Password123!',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.token).toBeTruthy();

    const badRes = await request(app).post('/api/auth/login').send({
      email: 'alice@acme.com',
      password: 'WrongPassword!',
    });
    expect(badRes.status).toBe(401);

    // NoSQL operator injection attempt is sanitized & rejected
    const injectionRes = await request(app).post('/api/auth/login').send({
      email: { $ne: null },
      password: { $ne: null },
    });
    expect(injectionRes.status).toBe(400);
  });

  test('protected endpoints require valid Bearer JWT', async () => {
    const noToken = await request(app).get('/api/auth/profile');
    expect(noToken.status).toBe(401);

    const badToken = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.status).toBe(401);
  });

  test('admin can add, update role, and remove members; non-admins are forbidden', async () => {
    const signup = await signupOrg('Acme Corp', 'Alice Admin', 'alice@acme.com');
    const adminToken = signup.body.data.token;

    // Add Agent
    const addAgent = await request(app)
      .post('/api/members')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Bob Agent',
        email: 'bob@acme.com',
        password: 'Password123!',
        role: 'agent',
      });
    expect(addAgent.status).toBe(201);
    expect(addAgent.body.data.role).toBe('agent');

    // Login as Agent and verify Agent cannot add members
    const agentLogin = await request(app).post('/api/auth/login').send({
      email: 'bob@acme.com',
      password: 'Password123!',
    });
    const agentToken = agentLogin.body.data.token;

    const agentAddRes = await request(app)
      .post('/api/members')
      .set('Authorization', `Bearer ${agentToken}`)
      .send({
        name: 'Charlie Viewer',
        email: 'charlie@acme.com',
        password: 'Password123!',
        role: 'viewer',
      });
    expect(agentAddRes.status).toBe(403);

    // Admin updates Bob's role to viewer
    const roleRes = await request(app)
      .patch(`/api/members/${addAgent.body.data.id}/role`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'viewer' });
    expect(roleRes.status).toBe(200);
    expect(roleRes.body.data.role).toBe('viewer');

    // Admin creates a ticket assigned to Bob, then removes Bob -> ticket gets unassigned
    const ticketRes = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Assigned ticket',
        description: 'Testing member removal unassigns ticket',
        priority: 'medium',
        assigneeId: addAgent.body.data.id,
      });
    expect(ticketRes.status).toBe(201);

    const removeRes = await request(app)
      .delete(`/api/members/${addAgent.body.data.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(removeRes.status).toBe(200);

    const updatedTicket = await Ticket.findById(ticketRes.body.data.id).lean();
    expect(updatedTicket.assigneeId).toBeNull();

    // Removed member's existing JWT is immediately rejected
    const revokedRes = await request(app)
      .get('/api/auth/profile')
      .set('Authorization', `Bearer ${agentToken}`);
    expect(revokedRes.status).toBe(401);
  });

  test('prevents cross-organization member listing, role updates, and deletion', async () => {
    const orgA = await signupOrg('Acme Corp', 'Alice Admin', 'alice@acme.com');
    const orgB = await signupOrg('Globex Inc', 'Greg Admin', 'greg@globex.com');

    const tokenA = orgA.body.data.token;
    const tokenB = orgB.body.data.token;

    const addA = await request(app)
      .post('/api/members')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        name: 'Bob Agent',
        email: 'bob@acme.com',
        password: 'Password123!',
        role: 'agent',
      });

    // Org B lists members -> must not see Org A members
    const listB = await request(app)
      .get('/api/members')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data).toHaveLength(1);
    expect(listB.body.data[0].email).toBe('greg@globex.com');

    // Org B tries to update Org A member role -> 404
    const crossRole = await request(app)
      .patch(`/api/members/${addA.body.data.id}/role`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ role: 'admin' });
    expect(crossRole.status).toBe(404);

    // Org B tries to remove Org A member -> 404
    const crossDelete = await request(app)
      .delete(`/api/members/${addA.body.data.id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(crossDelete.status).toBe(404);
  });
});
