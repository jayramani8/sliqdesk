const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { connectDB, disconnectDB } = require('../config/db');
const { ROLES, TICKET_STATUS, TICKET_PRIORITY } = require('../config/constants');
const Organization = require('../models/Organization');
const User = require('../models/User');
const Ticket = require('../models/Ticket');
const Comment = require('../models/Comment');

const SEED_PASSWORD = 'Password123!';

const seed = async () => {
  try {
    await connectDB(env.mongoUri);

    console.log('Clearing existing SliqDesk collections...');
    await Promise.all([
      Comment.deleteMany({}),
      Ticket.deleteMany({}),
      User.deleteMany({}),
      Organization.deleteMany({}),
    ]);

    const passwordHash = await bcrypt.hash(SEED_PASSWORD, env.bcryptSaltRounds);

    // Organization 1: Acme Corp
    const acmeOrg = await Organization.create({
      name: 'Acme Corp',
      slug: 'acme-corp',
    });

    const [acmeAdmin, acmeAgent, acmeViewer] = await User.create([
      {
        name: 'Alice Admin',
        email: 'admin@acme.com',
        passwordHash,
        role: ROLES.ADMIN,
        organizationId: acmeOrg._id,
      },
      {
        name: 'Alex Agent',
        email: 'agent@acme.com',
        passwordHash,
        role: ROLES.AGENT,
        organizationId: acmeOrg._id,
      },
      {
        name: 'Ava Viewer',
        email: 'viewer@acme.com',
        passwordHash,
        role: ROLES.VIEWER,
        organizationId: acmeOrg._id,
      },
    ]);

    const now = Date.now();
    const slaMs = env.slaTimeMinutes * 60 * 1000;
    const minsAgo = (m) => new Date(now - m * 60 * 1000);

    const acmeTickets = await Ticket.create([
      {
        title: 'Checkout API returning 502 errors in EU region',
        description: 'Customers in EU report intermittent 502 gateway errors during card checkout.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.URGENT,
        assigneeId: acmeAgent._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
        slaDeadline: new Date(now + slaMs),
      },
      {
        title: 'Production database replication lag above 30s',
        description: 'Read replicas are lagging behind primary during peak reporting jobs.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.URGENT,
        assigneeId: null,
        createdBy: acmeAdmin._id,
        isOverdue: true,
        slaDeadline: minsAgo(25),
        slaAlertSentAt: minsAgo(24),
      },
      {
        title: 'SSO login redirect loop on Safari 17',
        description: 'Enterprise SAML users on Safari 17 hit a redirect loop after MFA.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.IN_PROGRESS,
        priority: TICKET_PRIORITY.HIGH,
        assigneeId: acmeAgent._id,
        createdBy: acmeAgent._id,
        isOverdue: false,
        slaDeadline: new Date(now + slaMs),
        slaMetAt: minsAgo(2),
      },
      {
        title: 'Webhook delivery failing for Stripe invoice.paid events',
        description: 'Signature verification returns 400 on retried webhook payloads.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.HIGH,
        assigneeId: null,
        createdBy: acmeAdmin._id,
        isOverdue: true,
        slaDeadline: minsAgo(15),
        slaAlertSentAt: minsAgo(14),
      },
      {
        title: 'Password reset emails delayed by 12 minutes',
        description: 'Transactional SMTP queue shows elevated latency for Gmail recipients.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.IN_PROGRESS,
        priority: TICKET_PRIORITY.HIGH,
        assigneeId: acmeAdmin._id,
        createdBy: acmeAgent._id,
        isOverdue: false,
        slaDeadline: new Date(now + slaMs),
        slaMetAt: minsAgo(1),
      },
      {
        title: 'CSV export omits UTC timezone suffix on timestamps',
        description: 'Monthly analytics CSV timestamps lack timezone offset for regional teams.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: acmeAgent._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Role dropdown flickers on mobile Safari',
        description: 'Admin member management select menu jumps slightly on iOS 17.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.IN_PROGRESS,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: acmeAgent._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Add bulk archive option for resolved tickets',
        description: 'Support leads want a quick action to close tickets resolved > 7 days ago.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.LOW,
        assigneeId: null,
        createdBy: acmeAgent._id,
        isOverdue: false,
      },
      {
        title: 'Search filter does not reset pagination to page 1',
        description: 'Typing a search query while on page 2 previously showed empty results.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.RESOLVED,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: acmeAgent._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Update invoice PDF company headquarters address',
        description: 'Billing team requested updating the headquarters address on generated PDFs.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.RESOLVED,
        priority: TICKET_PRIORITY.LOW,
        assigneeId: null,
        createdBy: acmeAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Two-factor recovery codes download button unresponsive',
        description: 'Clicking Download Codes in Firefox did not trigger a file download.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.IN_PROGRESS,
        priority: TICKET_PRIORITY.HIGH,
        assigneeId: acmeAdmin._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
        slaDeadline: new Date(now + slaMs),
      },
      {
        title: 'Custom domain TLS certificate auto-renewal check',
        description: 'Verify Let’s Encrypt renewal cron completed for support.acme.com.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.RESOLVED,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: acmeAdmin._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Legacy webhook v1 deprecation notice',
        description: 'Completed migration for all v1 webhook consumers.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.CLOSED,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: acmeAdmin._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Q3 SOC2 access review sign-off',
        description: 'All admin and agent roles audited and confirmed.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.CLOSED,
        priority: TICKET_PRIORITY.LOW,
        assigneeId: acmeAdmin._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
      },
      {
        title: 'API rate limiter returning 429 for internal health probe',
        description: 'Whitelisted /api/health outside rate limiter.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.CLOSED,
        priority: TICKET_PRIORITY.HIGH,
        assigneeId: acmeAgent._id,
        createdBy: acmeAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Attachment preview fails for large PNG screenshots',
        description: 'Images over 4MB time out while generating thumbnails.',
        organizationId: acmeOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: null,
        createdBy: acmeAgent._id,
        isOverdue: false,
      },
    ]);

    await Comment.create([
      {
        ticketId: acmeTickets[2]._id,
        organizationId: acmeOrg._id,
        authorId: acmeAgent._id,
        body: 'Reproduced on Safari 17. Checking SameSite cookie flags on the SAML callback endpoint.',
      },
      {
        ticketId: acmeTickets[2]._id,
        organizationId: acmeOrg._id,
        authorId: acmeAdmin._id,
        body: 'Confirmed SameSite=None; Secure fixes the redirect loop in staging.',
      },
      {
        ticketId: acmeTickets[4]._id,
        organizationId: acmeOrg._id,
        authorId: acmeAdmin._id,
        body: 'Switched to secondary SMTP relay while primary queue drains.',
      },
    ]);

    // Organization 2: Globex Inc
    const globexOrg = await Organization.create({
      name: 'Globex Inc',
      slug: 'globex-inc',
    });

    const [globexAdmin, globexAgent, globexViewer] = await User.create([
      {
        name: 'Grace Admin',
        email: 'admin@globex.com',
        passwordHash,
        role: ROLES.ADMIN,
        organizationId: globexOrg._id,
      },
      {
        name: 'Gavin Agent',
        email: 'agent@globex.com',
        passwordHash,
        role: ROLES.AGENT,
        organizationId: globexOrg._id,
      },
      {
        name: 'Gina Viewer',
        email: 'viewer@globex.com',
        passwordHash,
        role: ROLES.VIEWER,
        organizationId: globexOrg._id,
      },
    ]);

    const globexTickets = await Ticket.create([
      {
        title: 'Warehouse barcode scanner sync lag',
        description: 'Inventory updates from handheld scanners are delayed by 10+ minutes.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.URGENT,
        assigneeId: null,
        createdBy: globexAdmin._id,
        isOverdue: false,
        slaDeadline: new Date(now + slaMs),
      },
      {
        title: 'EDI shipment manifest failing schema validation',
        description: 'Carrier API rejected batch #4921 due to missing weight unit.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.HIGH,
        assigneeId: globexAgent._id,
        createdBy: globexAdmin._id,
        isOverdue: true,
        slaDeadline: minsAgo(20),
        slaAlertSentAt: minsAgo(19),
      },
      {
        title: 'Export quarterly compliance CSV',
        description: 'Finance needs an automated export of Q4 ticket resolution metrics.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.IN_PROGRESS,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: globexAgent._id,
        createdBy: globexAgent._id,
        isOverdue: false,
      },
      {
        title: 'Onboarding portal password reset email styling',
        description: 'Logo alignment is slightly off in Outlook desktop clients.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.LOW,
        assigneeId: null,
        createdBy: globexAdmin._id,
        isOverdue: false,
      },
      {
        title: 'SAP ERP webhook timeout during nightly sync',
        description: 'Nightly batch job exceeds 30s timeout for >5,000 SKUs.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.IN_PROGRESS,
        priority: TICKET_PRIORITY.HIGH,
        assigneeId: globexAdmin._id,
        createdBy: globexAdmin._id,
        isOverdue: false,
        slaDeadline: new Date(now + slaMs),
        slaMetAt: minsAgo(3),
      },
      {
        title: 'Label printer driver crash on Windows 11 kiosks',
        description: 'Zebra thermal printer spooler restarts when printing multi-page labels.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: globexAgent._id,
        createdBy: globexAgent._id,
        isOverdue: false,
      },
      {
        title: 'Add French localization to dispatch dashboard',
        description: 'Montreal warehouse team requested French labels for shipment statuses.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.OPEN,
        priority: TICKET_PRIORITY.LOW,
        assigneeId: null,
        createdBy: globexAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Audit log retention policy set to 365 days',
        description: 'Configured TTL and archive pipeline for compliance.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.RESOLVED,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: globexAdmin._id,
        createdBy: globexAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Duplicate tracking notification SMS sent to customer',
        description: 'Added idempotency key to carrier webhook handler.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.RESOLVED,
        priority: TICKET_PRIORITY.HIGH,
        assigneeId: globexAgent._id,
        createdBy: globexAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Decommission legacy FTP dropbox server',
        description: 'All partners migrated to SFTP with key-based auth.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.CLOSED,
        priority: TICKET_PRIORITY.LOW,
        assigneeId: globexAdmin._id,
        createdBy: globexAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Supplier portal MFA enrollment guide',
        description: 'Published documentation and closed onboarding wave.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.CLOSED,
        priority: TICKET_PRIORITY.LOW,
        assigneeId: globexAgent._id,
        createdBy: globexAdmin._id,
        isOverdue: false,
      },
      {
        title: 'Return merchandise authorization form validation fix',
        description: 'Order number field now trims leading and trailing spaces.',
        organizationId: globexOrg._id,
        status: TICKET_STATUS.IN_PROGRESS,
        priority: TICKET_PRIORITY.MEDIUM,
        assigneeId: null,
        createdBy: globexAgent._id,
        isOverdue: false,
      },
    ]);

    await Comment.create([
      {
        ticketId: globexTickets[2]._id,
        organizationId: globexOrg._id,
        authorId: globexAdmin._id,
        body: 'Please include resolution duration and SLA status columns in the export.',
      },
      {
        ticketId: globexTickets[4]._id,
        organizationId: globexOrg._id,
        authorId: globexAdmin._id,
        body: 'Splitting the sync payload into 500-SKU chunks to stay well under the timeout.',
      },
    ]);

    console.log('Seed completed successfully!');
    console.log(`Organizations: ${acmeOrg.name}, ${globexOrg.name}`);
    console.log(
      `Users created: ${[acmeAdmin, acmeAgent, acmeViewer, globexAdmin, globexAgent, globexViewer].length} (password: ${SEED_PASSWORD})`
    );
    console.log(
      `Tickets created: ${acmeTickets.length} (${acmeOrg.name}), ${globexTickets.length} (${globexOrg.name})`
    );
  } finally {
    await disconnectDB();
  }
};

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
