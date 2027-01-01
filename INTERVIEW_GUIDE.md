# SliqDesk — Senior Technical Review & Interview Guide

Use this reference during your 60-minute technical review to explain architectural trade-offs, security boundaries, failure modes, and scaling paths for each major module.

---

## 1. Authentication & Organization Management (`authService.js`, `memberService.js`, `authenticate.js`)
- **What was implemented**: Signup (creates Organization + first Admin user), Login (`bcryptjs`), stateless Logout, `/profile` profile, and Admin-only member CRUD (`POST /members`, `PATCH /members/:id/role`, `DELETE /members/:id`).
- **Why this approach**: JWT carries `{ sub, orgId, role }`, and `authenticate.js` performs a lightweight `.lean()` lookup scoped to `{ _id: sub, organizationId: orgId }`. This combines stateless client auth with immediate revocation when a member is removed or has their role changed.
- **Alternatives considered**: Purely stateless JWTs (faster by 1 DB read, but removed members or demoted admins keep access until token expiry) or Redis-backed sessions (adds another infrastructure component).
- **Security considerations**: Bcrypt hashing (`select: false`), generic `401 Invalid email or password` (prevents email enumeration), rate limiting on `/api/auth/*`, cannot remove self or demote/remove the last Admin.
- **Performance considerations**: Indexed `{ email: 1 }` and `{ organizationId: 1, _id: 1 }` with minimal field projection + `.lean()`.
- **Failure scenarios**: Partial signup failure rolls back the newly created `Organization` so no orphaned org remains. Removing a member atomically unassigns their non-closed tickets while keeping comment audit history intact (`"Former Member"` fallback).
- **How it scales**: Add short-lived access tokens + rotating HttpOnly refresh tokens, or cache active user role/revocation flags in Redis with short TTL + invalidation on role/delete events.

---

## 2. Multi-Tenant Isolation (`tenantGuard.js`, `tenantQuery.js`)
- **What was implemented**: Immutable indexed `organizationId` on `User`, `Ticket`, and `Comment`; `tenantGuard` middleware strips client-supplied `organizationId` and binds `req.tenantId`; `withTenant(orgId, filter)` enforces `organizationId` on every Mongoose query; Joi `stripUnknown: true` blocks mass-assignment.
- **Why this approach**: Defense-in-depth at three layers (validation, middleware, and service query builder) prevents any single mistake from causing cross-tenant data leakage.
- **Alternatives considered**: Database-per-tenant (strongest physical isolation, high operational/connection-pool overhead) or Mongoose global plugins (harder to trace explicitly during audits and can fail silently on aggregations).
- **Security considerations**: Cross-tenant ID probes return `404` instead of `403` to prevent ID enumeration; cross-tenant assignee IDs are rejected with `400`.
- **Performance considerations**: `organizationId` is the leading key on all compound indexes (`{ organizationId: 1, createdAt: -1 }`, `{ organizationId: 1, status: 1, priority: 1, assigneeId: 1 }`), giving high selectivity and index-only tenant partitioning.
- **Failure scenarios**: Missing/malformed `organizationId` fails closed with `403 INVALID_TENANT_CONTEXT` before touching MongoDB.
- **How it scales**: Shard MongoDB collections on `{ organizationId: 1, _id: 1 }` so each tenant's working set stays co-located on a single shard.

---

## 3. Ticket & Comment Engine (`ticketService.js`, `commentService.js`)
- **What was implemented**: Full Ticket CRUD, multi-field filtering (`status`, `priority`, `assigneeId`, `isOverdue`, `search`), pagination, dashboard aggregation (`/stats`), directed status transitions, closed-ticket lock, Agent vs Admin assignment/update rules, and tenant-validated comments.
- **Why this approach**: Keeps controllers thin while putting state-machine and RBAC rules in services. Uses atomic status-guarded `findOneAndUpdate` to prevent concurrent update races (e.g., an edit racing with a close) and `$facet` aggregation for `/stats`.
- **Alternatives considered**: Mongoose `save()` with optimistic `__v` versioning or MongoDB multi-document transactions (requires replica set).
- **Security considerations**: Backend enforces all RBAC rules (Viewer blocked on write, Agent blocked on assignment and tickets assigned to others, closed tickets immutable). Regex search input is escaped to prevent ReDoS.
- **Performance considerations**: Compound indexes match filter predicates, `.lean()` avoids Mongoose hydration overhead, `Promise.all` runs page fetch and `countDocuments` in parallel, and `created.populate(...)` avoids redundant `findOne` round-trips.
- **Failure scenarios**: Concurrent status modification returns `409 CONCURRENT_MODIFICATION` so the client refreshes cleanly rather than silently overwriting state.
- **How it scales**: Replace offset pagination (`skip`) with cursor-based pagination (`_id < cursor`) for deep pages, and move search to MongoDB Atlas Search or a dedicated text index.

---

## 4. Real-Time Socket.IO Layer (`socketServer.js`)
- **What was implemented**: Authenticated Socket.IO server joining each verified socket into `org:{organizationId}` server-side and emitting `ticket:created`, `ticket:updated`, `comment:created`, and `ticket:overdue` strictly after DB commits.
- **Why this approach**: Clients never choose rooms or send `organizationId`; room membership is derived exclusively from the verified JWT + DB user check.
- **Alternatives considered**: Server-Sent Events (unidirectional, simpler, but Socket.IO handles reconnection/fallbacks cleanly) or client polling (higher latency and DB load).
- **Security considerations**: Unauthenticated handshakes fail in `io.use(...)`; cross-org rooms are unreachable by design.
- **Performance considerations**: Organization rooms avoid O(N) global broadcasts; frontend `useSocketEvent` hook uses a ref-stabilized handler to prevent listener churn and cleans up on unmount.
- **Failure scenarios**: Disconnections trigger automatic client reconnection with backoff; missed events during disconnection are reconciled on next REST fetch.
- **How it scales**: Plug in `@socket.io/redis-adapter` so multiple Node.js instances broadcast to the same `org:{organizationId}` rooms seamlessly.

---

## 5. Persistent SLA Worker (`slaService.js`, `slaWorker.js`)
- **What was implemented**: Persists `slaDeadline` on `high`/`urgent` tickets, stamps `slaMetAt` when an Admin/Agent comments, and runs a polling worker (`slaWorker.js`) that batch-checks comments (avoiding N+1 queries) and atomically claims overdue tickets via `findOneAndUpdate`.
- **Why this approach**: Pure `setTimeout` timers are lost on API restarts and break under multiple instances. Storing `slaDeadline`, `slaMetAt`, `isOverdue`, and `slaAlertSentAt` in MongoDB makes SLA monitoring durable, restart-safe, and idempotent.
- **Alternatives considered**: BullMQ + Redis (great for huge scale, adds Redis dependency) or external cron container.
- **Security considerations**: Alerts are emitted strictly to `org:${claimed.organizationId}`.
- **Performance considerations**: Compound index `{ isOverdue: 1, slaMetAt: 1, slaDeadline: 1 }`, bounded batch size (`50` per tick), overlap guard (`isRunning`), and single batched `Comment.find({ ticketId: { $in: candidateIds } })` query per tick.
- **Failure scenarios**: If the API crashes or restarts, `startSlaWorker()` runs an immediate tick on startup to catch any deadlines elapsed during downtime. If processing a single ticket throws, it remains unclaimed and is retried on the next tick.
- **How it scales**: Multiple backend instances can safely run the worker concurrently because `findOneAndUpdate` with `{ isOverdue: false, slaAlertSentAt: null }` acts as an atomic compare-and-swap lock. At very high volume, migrate to BullMQ delayed jobs backed by Redis while keeping the same DB idempotency guard.
