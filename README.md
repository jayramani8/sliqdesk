# SliqDesk — Multi-Tenant Support Desk SaaS

SliqDesk is a multi-tenant support desk SaaS application built with **Node.js, Express, MongoDB/Mongoose, Socket.IO, React, and Docker Compose**. It enforces strict organization-level data isolation, role-based access control (RBAC), real-time updates over authenticated organization rooms, and a restart-safe persistent SLA alert worker.

---

## Quick Start — How to Start Both Servers

### Option 1: Docker Compose (Starts MongoDB + Backend + Frontend)
Run from the project root:
```bash
docker compose up --build
```
Seed demo organizations & tickets (in a second terminal while running):
```bash
docker compose exec backend npm run seed
```

### Option 2: Local Development (Without Docker)
1. Ensure MongoDB is running locally on `localhost:27017`.
2. Create `backend/.env` (if not already present):
   ```bash
   cp backend/.env.example backend/.env
   # Set MONGO_URI=mongodb://localhost:27017/sliqdesk in backend/.env
   ```
3. Install dependencies & seed sample data (first time only):
   ```bash
   cd backend && npm install && npm run seed
   cd ../frontend && npm install
   ```
4. **Start Backend (Port `8000`)** — Terminal 1:
   ```bash
   cd backend && npm run dev
   ```
5. **Start Frontend (Port `3000`)** — Terminal 2:
   ```bash
   cd frontend && npm run dev
   ```
   *(Or run both in one terminal from the project root)*:
   ```bash
   (cd backend && npm run dev) & (cd frontend && npm run dev) && wait
   ```

- **Frontend UI:** http://localhost:3000
- **Backend Health Check:** http://localhost:8000/api/health
- **Demo Admin Login:** `admin@acme.com` / `Password123!`

---

## 1. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Backend** | Node.js 20, Express.js (CommonJS), MongoDB, Mongoose, JWT (`jsonwebtoken`), `bcryptjs`, Joi, Socket.IO, Helmet, CORS, `express-rate-limit` |
| **Frontend** | React 18 (JavaScript), Vite, React Router v6, Axios, Context API, `socket.io-client` |
| **Testing & Quality** | Jest, Supertest, `mongodb-memory-server`, ESLint, Prettier |
| **DevOps** | Docker, Docker Compose, Nginx (SPA & reverse proxy), MongoDB 7 container with persistent volume |

---

## 2. Architecture

### Why Modular Monolithic Architecture?
A **Modular Monolith** provides clear domain boundaries (`auth`, `members`, `tickets`, `comments`, `sla`, `sockets`) without the operational overhead of microservices (distributed transactions, service discovery, network serialization latency). Each domain is independently testable and can be extracted into a separate service later if traffic requires it.

### Why MVC + Service Layer?
- **Routes**: Bind endpoints, rate limits, authentication, role guards, and Joi validation.
- **Controllers**: Stay thin — read validated input and `req.user`, invoke services, and return standardized JSON responses.
- **Services**: Own business rules, tenant isolation, status transitions, and post-commit Socket.IO emissions.
- **Models**: Encapsulate Mongoose schemas, validation, immutability rules, and indexes.

### System Architecture Diagram

```mermaid
flowchart LR
    Browser["React SPA (Port 3000)"]
    Nginx["Nginx / Vite Proxy (Port 3000)"]
    API["Express REST API (Port 8000)"]
    WS["Socket.IO Server (Port 8000)"]
    Worker["Persistent SLA Worker"]
    DB[("MongoDB 7 (Port 27017)")]

    Browser --> Nginx
    Nginx -->|"/api/*"| API
    Nginx -->|"/socket.io/*"| WS
    API -->|"Tenant-Scoped Queries"| DB
    API -->|"Emit after DB Commit"| WS
    Worker -->|"Periodic Atomic Poll"| DB
    Worker -->|"Emit ticket:overdue"| WS
```

---

## 3. Folder Structure

```text
sliqdesk/
├── docker-compose.yml
├── .env.example
├── README.md
├── backend/
│   ├── src/
│   │   ├── config/          # constants.js, env.js, db.js, logger.js
│   │   ├── models/          # Organization.js, User.js, Ticket.js, Comment.js
│   │   ├── controllers/     # authController.js, memberController.js, ticketController.js, commentController.js
│   │   ├── services/        # authService.js, memberService.js, ticketService.js, commentService.js, slaService.js
│   │   ├── routes/          # authRoutes.js, memberRoutes.js, ticketRoutes.js
│   │   ├── middleware/      # authenticate.js, authorizeRoles.js, validate.js, sanitizeRequest.js, rateLimiter.js, errorHandler.js
│   │   ├── workers/         # slaWorker.js
│   │   ├── sockets/         # socketServer.js
│   │   ├── utils/           # AppError.js, apiResponse.js, asyncHandler.js, pagination.js, tenantQuery.js, sanitize.js
│   │   ├── seeds/           # seed.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/               # setup.js, authAndMembers.test.js, ticketsAndComments.test.js, slaAndSocket.test.js
│   ├── Dockerfile
│   ├── package.json
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/             # client.js, services.js
    │   ├── context/         # AuthContext.jsx, SocketContext.jsx
    │   ├── components/      # Layout.jsx, ProtectedRoute.jsx, Badges.jsx, Pagination.jsx
    │   ├── pages/           # Signup, Login, Dashboard, TicketList, TicketDetail, CreateTicket, EditTicket, Members, Profile
    │   ├── styles/          # app.css
    │   ├── utils/           # constants.js
    │   ├── App.jsx
    │   └── main.jsx
    ├── Dockerfile
    ├── nginx.conf
    ├── package.json
    └── .env.example
```

---

## 4. Installation & Running

### Option A: Docker Compose (Recommended)

Start MongoDB, Backend (port `8000`), and Frontend (port `3000`) with a single command:

```bash
docker compose up --build
```

Seed the two demo organizations (run in a second terminal while containers are up):

```bash
docker compose exec backend npm run seed
```

**How Docker services communicate**:
- `backend` connects to MongoDB using the Docker Compose service hostname `mongodb` (`mongodb://mongodb:27017/sliqdesk`) and waits for MongoDB's healthcheck before starting.
- `frontend` (Nginx on port `3000`) serves the compiled React SPA and reverse-proxies `/api/*` and `/socket.io/*` (with WebSocket `Upgrade` headers) to `http://backend:8000`.
- MongoDB data is persisted across restarts in the named Docker volume `mongodb_data`.

### Option B: Local Development (Without Docker)

1. Start a local MongoDB instance on `localhost:27017`.
2. Backend:
   ```bash
   cd backend
   cp .env.example .env
   # Update MONGO_URI in .env to mongodb://localhost:27017/sliqdesk
   npm install
   npm run seed
   npm run dev
   ```
3. Frontend:
   ```bash
   cd frontend
   cp .env.example .env
   npm install
   npm run dev
   ```
4. Open `http://localhost:3000`.

---

## 5. Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Runtime mode (`development`, `production`, `test`) |
| `PORT` | `8000` | Backend HTTP + Socket.IO server port |
| `MONGO_URI` | `mongodb://mongodb:27017/sliqdesk` | MongoDB connection string |
| `JWT_SECRET` | *(dev default in compose)* | Secret used to sign/verify JWT tokens (required in non-test env) |
| `JWT_EXPIRES_IN` | `24h` | JWT expiration window |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated allowed CORS origins |
| `SLA_TIME_MINUTES` | `5` | SLA response window (minutes) for `high` and `urgent` tickets |
| `SLA_POLL_INTERVAL_MS` | `15000` | Polling frequency (ms) of the persistent SLA worker |
| `BCRYPT_SALT_ROUNDS` | `10` | Bcrypt hashing cost factor |

---

## 6. Seeded Login Credentials

Run `npm run seed` inside `backend/` (or `docker compose exec backend npm run seed`). All six seeded accounts use password **`Password123!`**.

| Organization | Role | Name | Email | Password |
| --- | --- | --- | --- | --- |
| **Acme Corp** | Admin | Alice Admin | `admin@acme.com` | `Password123!` |
| **Acme Corp** | Agent | Alex Agent | `agent@acme.com` | `Password123!` |
| **Acme Corp** | Viewer | Ava Viewer | `viewer@acme.com` | `Password123!` |
| **Globex Inc** | Admin | Grace Admin | `admin@globex.com` | `Password123!` |
| **Globex Inc** | Agent | Gavin Agent | `agent@globex.com` | `Password123!` |
| **Globex Inc** | Viewer | Gina Viewer | `viewer@globex.com` | `Password123!` |

Each organization is seeded with separate tickets and comments to demonstrate strict tenant isolation.

---

## 7. API Endpoint Documentation

All responses follow a consistent envelope:
- Success: `{ "success": true, "message": "...", "data": ..., "meta": ... }`
- Error: `{ "success": false, "code": "...", "message": "...", "details": [...] }`

### Authentication (`/api/auth`)
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/signup` | Public | Creates a new Organization + first Admin user, returns JWT |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns JWT |
| `POST` | `/api/auth/logout` | Bearer JWT | Stateless logout confirmation |
| `GET` | `/api/auth/profile` | Bearer JWT | Returns authenticated user & organization |

### Organization Members (`/api/members`)
| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/members` | Admin, Agent, Viewer | Lists members of the authenticated user's organization |
| `POST` | `/api/members` | Admin | Adds a new member to the organization |
| `PATCH` | `/api/members/:memberId/role` | Admin | Updates a member's role (blocks demoting last Admin) |
| `DELETE` | `/api/members/:memberId` | Admin | Removes a member and unassigns their non-closed tickets |

### Tickets & Comments (`/api/tickets`)
| Method | Endpoint | Roles | Description |
| --- | --- | --- | --- |
| `GET` | `/api/tickets/stats` | Admin, Agent, Viewer | Aggregated dashboard counts (status, priority, overdue, unassigned) |
| `GET` | `/api/tickets` | Admin, Agent, Viewer | Paginated ticket list (`status`, `priority`, `assigneeId`, `isOverdue`, `search`, `page`, `limit`) |
| `POST` | `/api/tickets` | Admin, Agent | Creates ticket (only Admin may pass `assigneeId`) |
| `GET` | `/api/tickets/:ticketId` | Admin, Agent, Viewer | Ticket details scoped to organization |
| `PATCH` | `/api/tickets/:ticketId` | Admin, Agent | Updates ticket (Agent limited to unassigned or self-assigned; enforces status transitions & closed lock) |
| `PATCH` | `/api/tickets/:ticketId/assign` | Admin | Assigns or unassigns a ticket to a member in the same organization |
| `GET` | `/api/tickets/:ticketId/comments` | Admin, Agent, Viewer | Lists comments for a tenant-owned ticket |
| `POST` | `/api/tickets/:ticketId/comments` | Admin, Agent | Adds a comment (blocked on closed tickets; marks SLA met if within deadline) |

---

## 8. Security, Authentication & RBAC

### JWT Authentication
- Passwords are hashed with `bcryptjs` (`passwordHash` has `select: false` on the Mongoose schema).
- JWTs encode `{ sub: userId, orgId: organizationId, role }`.
- `authenticate` middleware verifies the signature and performs a lightweight `.lean()` lookup on `{ _id: payload.sub, organizationId: payload.orgId }`. This ensures removed users lose access immediately and role changes take effect without waiting for token expiration.

### Multi-Tenant Isolation
- Every business document (`User`, `Ticket`, `Comment`) stores an immutable, indexed `organizationId`.
- Joi schemas use `stripUnknown: true`, stripping any client-injected `organizationId`, `role`, `isOverdue`, or `createdBy`.
- Every service query uses `withTenant(req.user.organizationId, filter)`, which unconditionally overwrites `organizationId` with the authenticated tenant's `ObjectId`.
- Cross-organization resource probes return `404 Not Found` to avoid leaking resource existence.
- Cross-organization assignee IDs are rejected with `400 INVALID_ASSIGNEE`.

### Role Permissions Matrix

| Permission | Admin | Agent | Viewer |
| --- | :---: | :---: | :---: |
| View org tickets & comments | Yes | Yes | Yes |
| Create tickets | Yes | Yes | No |
| Add comments | Yes | Yes | No |
| Update any org ticket | Yes | Unassigned or assigned to self only | No |
| Assign / reassign tickets | Yes | No | No |
| Manage org members | Yes | No | No |

### Additional Security Controls
- `helmet` HTTP security headers and strict `cors` origin allow-list.
- `sanitizeRequest` middleware strips `$` and `.` keys to mitigate NoSQL injection.
- `express-rate-limit` protects `/api/auth/*` and `/api/*`.
- Centralized `errorHandler` masks internal error stacks in production and redacts sensitive fields (`password`, `token`, `authorization`, `secret`) in structured logs.

---

## 9. Socket.IO Architecture

- Every WebSocket connection is authenticated in `io.use(...)` using the JWT from `socket.handshake.auth.token` (or `Authorization` header).
- The server verifies the user in MongoDB and joins `org:${socket.user.organizationId}` server-side. Clients can never specify or join arbitrary rooms.
- Events emitted **only after successful DB persistence**:
  - `ticket:created`
  - `ticket:updated`
  - `comment:created`
  - `ticket:overdue`

---

## 10. Persistent SLA Worker Architecture

- When a `high` or `urgent` ticket is created (or escalated to `high`/`urgent`), `slaDeadline = createdAt + SLA_TIME_MINUTES` is persisted on the `Ticket` document in MongoDB.
- When an `admin` or `agent` posts a comment before breach, `slaMetAt` is atomically stamped on the ticket.
- `src/workers/slaWorker.js` polls MongoDB on `SLA_POLL_INTERVAL_MS` (and immediately on startup to catch breaches that occurred during downtime).
- `src/services/slaService.js` performs an **atomic compare-and-swap** via `Ticket.findOneAndUpdate({ _id, isOverdue: false, slaMetAt: null, slaAlertSentAt: null, status: { $ne: 'closed' } }, { $set: { isOverdue: true, slaAlertSentAt: now } })`.
  - **Survives API restarts**: All deadline state is stored in MongoDB, not `setTimeout`.
  - **Idempotent & multi-instance safe**: Only one worker can flip `isOverdue: false -> true`, preventing duplicate `ticket:overdue` alerts.

### How to Trigger and Test SLA Alerts
1. Set `SLA_TIME_MINUTES=1` and `SLA_POLL_INTERVAL_MS=5000` in `.env` (or `docker-compose.yml`).
2. Start the stack and log in as `admin@acme.com` in the browser.
3. Create a **High** or **Urgent** priority ticket without adding any comment.
4. *(Optional restart test)* Restart the backend container/process (`docker compose restart backend`) before the 1 minute elapses.
5. After 1 minute, the SLA worker marks the ticket `isOverdue: true` and pushes a real-time `ticket:overdue` banner to all connected Acme Corp users (and **not** to Globex Inc users).
6. Alternatively, run the automated SLA test suite: `cd backend && npm test`.

---

## 11. Database Indexes

| Collection | Index | Purpose |
| --- | --- | --- |
| `organizations` | `{ slug: 1 }` (unique) | Unique organization slugs |
| `users` | `{ email: 1 }` (unique) | Fast login & global email uniqueness |
| `users` | `{ organizationId: 1, role: 1 }` | Tenant member listing & Admin count checks |
| `users` | `{ organizationId: 1, _id: 1 }` | Fast tenant-scoped auth & assignee verification |
| `tickets` | `{ organizationId: 1, createdAt: -1 }` | Paginated default ticket queue per tenant |
| `tickets` | `{ organizationId: 1, status: 1, priority: 1, assigneeId: 1 }` | Multi-filter ticket queries per tenant |
| `tickets` | `{ organizationId: 1, _id: 1 }` | Tenant-scoped single-ticket lookups |
| `tickets` | `{ isOverdue: 1, slaMetAt: 1, slaDeadline: 1 }` | Efficient SLA worker polling without full collection scans |
| `comments` | `{ organizationId: 1, ticketId: 1, createdAt: 1 }` | Chronological tenant-scoped comment listing |

---

## 12. Testing & Linting Commands

### Backend
```bash
cd backend
npm test          # Runs Jest + Supertest + mongodb-memory-server + Socket.IO tests
npm run lint      # Runs ESLint
npm run format:check
```

### Frontend
```bash
cd frontend
npm run lint      # Runs ESLint
npm run build     # Verifies production Vite bundle
```

---

## 13. Implementation Status

| Feature | Status | Notes |
| --- | --- | --- |
| Modular Monolith (MVC + Service Layer) | **Done** | Clean separation across routes, controllers, services, models, middleware |
| Auth & Organization Management (Signup, Login, Logout, Member CRUD) | **Done** | Verified via Jest/Supertest |
| Multi-Tenant Security & Cross-Org Isolation | **Done** | Verified via explicit cross-tenant REST & Socket.IO tests |
| Role-Based Access Control (Admin / Agent / Viewer) | **Done** | Enforced in backend middleware + services and reflected in React UI |
| Ticket CRUD, Filters, Pagination, Status Transitions, Closed Lock | **Done** | Verified via Jest/Supertest |
| Comment Management | **Done** | Verified via Jest/Supertest |
| Authenticated Socket.IO & Org Rooms | **Done** | Verified via live `socket.io-client` integration tests |
| Persistent Restart-Safe Idempotent SLA Worker | **Done** | Verified via automated SLA & idempotency tests |
| React Frontend (All 9 Screens) | **Done** | ESLint clean and Vite production build verified |
| Seed Script (2 Orgs, 6 Users, Sample Tickets) | **Done** | Located at `backend/src/seeds/seed.js` |
| Dockerfiles & `docker-compose.yml` | **Partial** | Files authored and configured; live `docker compose up --build` not executed in this environment because Docker CLI is not installed on the build host |

---

## 14. Assumptions, Scalability Bottlenecks & Future Improvements

### Assumptions
- Emails are globally unique across organizations so login requires only email + password (no org slug prompt).
- Closed tickets are completely immutable (both edits and new comments are blocked).
- Removing a member unassigns their non-closed tickets and preserves historical comment records with a `"Former Member"` display fallback.

### Potential Scalability Bottlenecks & Future Improvements
1. **Horizontal Socket.IO Scaling**: Add `@socket.io/redis-adapter` so room broadcasts fan out across multiple backend replicas.
2. **Distributed Job Queue**: For very high ticket volumes, move SLA polling to BullMQ + Redis or MongoDB Change Streams while retaining the atomic DB guard.
3. **Refresh Tokens & Token Revocation**: Add short-lived access tokens + HttpOnly refresh token cookies with rotation.
4. **Full-Text Search**: Replace regex title filtering with MongoDB Atlas Search or a text index when ticket counts grow large.
5. **Audit Logging**: Record immutable audit trails for role changes, ticket status transitions, and assignments.

---

## 15. AI Tools Used
- **Antigravity (AI Coding Assistant)** was used to assist with architecture design, modular code generation, test authoring, and documentation review. All architecture decisions, security boundaries, and test assertions were verified against the assignment requirements.
