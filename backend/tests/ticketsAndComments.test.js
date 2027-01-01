const request = require('supertest');
const createApp = require('../src/app');

const app = createApp();

const setupOrgWithRoles = async (prefix) => {
  const signup = await request(app).post('/api/auth/signup').send({
    organizationName: `${prefix} Org`,
    name: `${prefix} Admin`,
    email: `admin@${prefix}.com`,
    password: 'Password123!',
  });

  const adminToken = signup.body.data.token;
  const adminUser = signup.body.data.user;
  const org = signup.body.data.organization;

  const agentCreate = await request(app)
    .post('/api/members')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: `${prefix} Agent`,
      email: `agent@${prefix}.com`,
      password: 'Password123!',
      role: 'agent',
    });

  const viewerCreate = await request(app)
    .post('/api/members')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      name: `${prefix} Viewer`,
      email: `viewer@${prefix}.com`,
      password: 'Password123!',
      role: 'viewer',
    });

  const agentLogin = await request(app).post('/api/auth/login').send({
    email: `agent@${prefix}.com`,
    password: 'Password123!',
  });
  const viewerLogin = await request(app).post('/api/auth/login').send({
    email: `viewer@${prefix}.com`,
    password: 'Password123!',
  });

  return {
    org,
    admin: { user: adminUser, token: adminToken },
    agent: { user: agentCreate.body.data, token: agentLogin.body.data.token },
    viewer: { user: viewerCreate.body.data, token: viewerLogin.body.data.token },
  };
};

describe('Tickets, Comments, RBAC & Cross-Tenant Isolation', () => {
  test('enforces role permissions on ticket creation, update, assignment, and comments', async () => {
    const orgA = await setupOrgWithRoles('acme');

    // Viewer cannot create ticket
    const viewerCreate = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${orgA.viewer.token}`)
      .send({ title: 'Blocked', description: 'Viewer should be blocked', priority: 'low' });
    expect(viewerCreate.status).toBe(403);

    // Agent can create unassigned ticket
    const agentCreate = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${orgA.agent.token}`)
      .send({ title: 'Printer broken', description: 'Paper jam on floor 2', priority: 'medium' });
    expect(agentCreate.status).toBe(201);
    const ticketId = agentCreate.body.data.id;

    // Agent cannot assign tickets
    const agentAssign = await request(app)
      .patch(`/api/tickets/${ticketId}/assign`)
      .set('Authorization', `Bearer ${orgA.agent.token}`)
      .send({ assigneeId: orgA.agent.user.id });
    expect(agentAssign.status).toBe(403);

    // Admin assigns ticket to Admin -> Agent cannot update ticket assigned to someone else
    const adminAssign = await request(app)
      .patch(`/api/tickets/${ticketId}/assign`)
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ assigneeId: orgA.admin.user.id });
    expect(adminAssign.status).toBe(200);
    expect(adminAssign.body.data.assigneeId).toBe(orgA.admin.user.id);

    const agentBlockedUpdate = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${orgA.agent.token}`)
      .send({ status: 'in_progress' });
    expect(agentBlockedUpdate.status).toBe(403);

    // Admin reassigns to Agent -> Agent can now update
    await request(app)
      .patch(`/api/tickets/${ticketId}/assign`)
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ assigneeId: orgA.agent.user.id });

    const agentUpdate = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${orgA.agent.token}`)
      .send({ status: 'in_progress' });
    expect(agentUpdate.status).toBe(200);
    expect(agentUpdate.body.data.status).toBe('in_progress');

    // Viewer can view ticket & comments, cannot add comments
    const viewerGet = await request(app)
      .get(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${orgA.viewer.token}`);
    expect(viewerGet.status).toBe(200);

    const viewerComment = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${orgA.viewer.token}`)
      .send({ body: 'Viewer comment' });
    expect(viewerComment.status).toBe(403);

    // Agent can add comment
    const agentComment = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${orgA.agent.token}`)
      .send({ body: 'Investigating this now' });
    expect(agentComment.status).toBe(201);

    const listComments = await request(app)
      .get(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${orgA.viewer.token}`);
    expect(listComments.status).toBe(200);
    expect(listComments.body.data).toHaveLength(1);
    expect(listComments.body.data[0].body).toBe('Investigating this now');
  });

  test('enforces status transitions and prevents modifying or commenting on closed tickets', async () => {
    const orgA = await setupOrgWithRoles('acme');

    const created = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ title: 'API timeout', description: '504 on checkout', priority: 'high' });
    const ticketId = created.body.data.id;

    // open -> resolved (allowed)
    const resolved = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ status: 'resolved' });
    expect(resolved.status).toBe(200);

    // resolved -> open (disallowed transition; must go through in_progress or closed)
    const invalidTransition = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ status: 'open' });
    expect(invalidTransition.status).toBe(400);
    expect(invalidTransition.body.code).toBe('INVALID_STATUS_TRANSITION');

    // resolved -> closed (allowed)
    const closed = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ status: 'closed' });
    expect(closed.status).toBe(200);

    // Closed ticket cannot be modified
    const modifyClosed = await request(app)
      .patch(`/api/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ title: 'Trying to edit closed ticket' });
    expect(modifyClosed.status).toBe(400);
    expect(modifyClosed.body.code).toBe('TICKET_CLOSED');

    // Closed ticket cannot be commented on
    const commentClosed = await request(app)
      .post(`/api/tickets/${ticketId}/comments`)
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ body: 'Late comment' });
    expect(commentClosed.status).toBe(400);
    expect(commentClosed.body.code).toBe('TICKET_CLOSED');
  });

  test('strictly isolates tickets, comments, and assignees across organizations', async () => {
    const orgA = await setupOrgWithRoles('acme');
    const orgB = await setupOrgWithRoles('globex');

    // Org A creates ticket, attempting to spoof organizationId in body -> must be ignored
    const ticketA = await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({
        title: 'Acme Confidential Ticket',
        description: 'Only Acme should see this',
        priority: 'urgent',
        organizationId: orgB.org.id,
      });
    expect(ticketA.status).toBe(201);
    expect(ticketA.body.data.organizationId).toBe(orgA.org.id);

    const ticketAId = ticketA.body.data.id;

    // Org B cannot see Org A ticket in list
    const listB = await request(app)
      .get(`/api/tickets?organizationId=${orgA.org.id}`)
      .set('Authorization', `Bearer ${orgB.admin.token}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data).toHaveLength(0);

    // Org B cannot fetch Org A ticket details
    const getCross = await request(app)
      .get(`/api/tickets/${ticketAId}`)
      .set('Authorization', `Bearer ${orgB.admin.token}`);
    expect(getCross.status).toBe(404);

    // Org B cannot update Org A ticket
    const updateCross = await request(app)
      .patch(`/api/tickets/${ticketAId}`)
      .set('Authorization', `Bearer ${orgB.admin.token}`)
      .send({ title: 'Hacked' });
    expect(updateCross.status).toBe(404);

    // Org B cannot list or add comments on Org A ticket
    const listCommentsCross = await request(app)
      .get(`/api/tickets/${ticketAId}/comments`)
      .set('Authorization', `Bearer ${orgB.admin.token}`);
    expect(listCommentsCross.status).toBe(404);

    const addCommentCross = await request(app)
      .post(`/api/tickets/${ticketAId}/comments`)
      .set('Authorization', `Bearer ${orgB.admin.token}`)
      .send({ body: 'Cross-tenant intrusion' });
    expect(addCommentCross.status).toBe(404);

    // Org A Admin cannot assign a ticket to an Org B user
    const crossAssign = await request(app)
      .patch(`/api/tickets/${ticketAId}/assign`)
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ assigneeId: orgB.agent.user.id });
    expect(crossAssign.status).toBe(400);
  });

  test('supports filtering and pagination on ticket list', async () => {
    const orgA = await setupOrgWithRoles('acme');

    await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ title: 'Ticket 1', description: 'Desc 1', priority: 'low' });
    await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({
        title: 'Ticket 2',
        description: 'Desc 2',
        priority: 'urgent',
        assigneeId: orgA.agent.user.id,
      });
    await request(app)
      .post('/api/tickets')
      .set('Authorization', `Bearer ${orgA.admin.token}`)
      .send({ title: 'Ticket 3', description: 'Desc 3', priority: 'urgent' });

    const paged = await request(app)
      .get('/api/tickets?priority=urgent&page=1&limit=1')
      .set('Authorization', `Bearer ${orgA.admin.token}`);
    expect(paged.status).toBe(200);
    expect(paged.body.data).toHaveLength(1);
    expect(paged.body.meta.total).toBe(2);
    expect(paged.body.meta.totalPages).toBe(2);
    expect(paged.body.meta.hasNextPage).toBe(true);

    const unassigned = await request(app)
      .get('/api/tickets?assigneeId=unassigned')
      .set('Authorization', `Bearer ${orgA.admin.token}`);
    expect(unassigned.status).toBe(200);
    expect(unassigned.body.data).toHaveLength(2);
  });
});
