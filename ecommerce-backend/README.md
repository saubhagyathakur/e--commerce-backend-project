# E-Commerce Backend API

A production-grade, modular E-Commerce REST API built with **Node.js**, **TypeScript**, **Express 5**, **Zod**, and **SQLite (`node:sqlite`)** using ACID transactions, integer-cents money math, JWT refresh-token rotation with reuse detection, and idempotent checkout.

---

## Architecture & Engineering Highlights

- **Zero External Database Setup**: Uses Node.js built-in `node:sqlite` (`DatabaseSync`) with WAL mode, foreign-key enforcement (`PRAGMA foreign_keys = ON`), busy timeouts, and atomic `BEGIN IMMEDIATE` / `SAVEPOINT` transactions.
- **Exact Money Math**: All prices, discounts, shipping, taxes, and totals are stored and calculated in **integer cents** to eliminate floating-point rounding errors.
- **Auth & Security**:
  - `bcryptjs` password hashing (cost 10)
  - Short-lived JWT access tokens + rotating refresh tokens stored as SHA-256 hashes
  - **Refresh token reuse detection**: replaying a rotated token revokes the entire token family
  - Active-account verification on every authenticated request (suspensions take effect immediately)
  - Role-Based Access Control (`customer`, `admin`), `helmet`, `cors`, and `express-rate-limit`
- **Transactional & Idempotent Checkout**:
  - Supports `Idempotency-Key` header with payload hash verification (`409` on payload mismatch, cached replay on retry)
  - Atomic conditional stock deduction (`stock_quantity >= requested`) prevents overselling
  - Atomic coupon validation and `used_count` increment
  - Order cancellation restores inventory, releases coupon usage, and records refunds
  - Strict order state machine (`pending -> processing -> shipped -> delivered`, or `cancelled`)
- **Observability & Docs**:
  - Structured JSON request logs with `X-Request-Id` correlation and latency tracking
  - `GET /health` and `GET /ready` probes
  - OpenAPI 3.0.3 spec at `GET /api/v1/openapi.json`

---

## Project Structure

```text
ecommerce-backend/
├── src/
│   ├── config/env.ts              # Zod-validated environment configuration
│   ├── db/
│   │   ├── connection.ts          # SQLite connection + nested transaction helper
│   │   ├── schema.ts              # Tables, constraints, and indexes
│   │   └── seed.ts                # Idempotent demo data seeder
│   ├── docs/openapi.ts            # OpenAPI 3.0.3 specification
│   ├── middleware/
│   │   ├── auth.ts                # JWT verification & RBAC middleware
│   │   ├── errorHandler.ts        # Standardized JSON error responses
│   │   ├── requestContext.ts      # Request ID & structured HTTP logging
│   │   └── validate.ts            # Zod request validation
│   ├── modules/
│   │   ├── analytics/             # Admin revenue, order & inventory metrics
│   │   ├── auth/                  # Register, login, refresh rotation, logout
│   │   ├── cart/                  # Shopping cart with live stock checks
│   │   ├── categories/            # Categories CRUD + cycle guard
│   │   ├── coupons/               # Promo codes CRUD & validation
│   │   ├── orders/                # Idempotent checkout, payments, cancellation, status flow
│   │   ├── products/              # Products CRUD, search/filter/sort, stock adjustments
│   │   ├── reviews/               # Verified-purchase reviews & rating aggregation
│   │   ├── users/                 # Profile, password change, shipping addresses, admin users
│   │   └── wishlist/              # User product wishlist
│   ├── utils/                     # Errors, logger, crypto, money, response helpers
│   ├── app.ts                     # Express 5 application factory
│   └── server.ts                  # HTTP entrypoint with graceful shutdown
└── tests/                         # node:test + Supertest integration suite
```

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env` (already preconfigured for local development):
```bash
cp .env.example .env
```

### 3. Seed Sample Data (Optional)
```bash
npm run seed
```
Seeded accounts:
- **Admin**: `admin@store.local` / `Admin123!`
- **Customer**: `customer@store.local` / `Customer123!`
- **Coupons**: `WELCOME15`, `SAVE10`

### 4. Run Server
```bash
# Development (watch mode)
npm run dev

# Production build & start
npm run build
npm start
```

### 5. Verify Quality
```bash
npm run typecheck
npm run build
npm test
```

---

## API Endpoints (`/api/v1`)

| Group | Endpoints |
|-------|-----------|
| **System** | `GET /health`, `GET /ready`, `GET /api/v1/openapi.json` |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout` |
| **Users & Addresses** | `GET /users/me`, `PATCH /users/me`, `POST /users/me/change-password`, `GET/POST /users/me/addresses`, `PATCH/DELETE /users/me/addresses/:id` |
| **Catalog** | `GET/POST /categories`, `GET /categories/:idOrSlug`, `PATCH/DELETE /categories/:id`, `GET/POST /products`, `GET /products/:idOrSlug`, `PATCH/DELETE /products/:id`, `PATCH /products/:id/stock` |
| **Reviews & Wishlist** | `GET/POST /products/:productId/reviews`, `DELETE /products/:productId/reviews/:reviewId`, `GET /wishlist`, `POST/DELETE /wishlist/:productId` |
| **Cart & Coupons** | `GET/DELETE /cart`, `POST /cart/items`, `PATCH/DELETE /cart/items/:productId`, `POST /coupons/validate` |
| **Orders** | `POST /orders`, `GET /orders`, `GET /orders/:id`, `POST /orders/:id/pay`, `POST /orders/:id/cancel` |
| **Admin** | `GET /admin/analytics`, `GET /admin/inventory/low-stock`, `GET /admin/orders`, `PATCH /admin/orders/:id/status`, `GET/POST /admin/coupons`, `PATCH/DELETE /admin/coupons/:id`, `GET /admin/users`, `PATCH /admin/users/:id/role`, `PATCH /admin/users/:id/status` |
