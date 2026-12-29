# Integrated Retail Server

A TypeScript/Express backend for integrated retail operations.

## Security and authentication

- Argon2id password hashing
- HTTP-only, secure, SameSite session cookies
- CSRF protection for state-changing requests
- Session fingerprint and session rotation
- Brute-force login lockout
- Global rate limiting and login attempt throttling
- XSS input sanitization and security headers
- Role-based authorization and resource ownership checks
- Parameterized Prisma database access

### Roles

- SUPER_ADMIN
- BUSINESS_OWNER
- ADMIN
- BRANCH_MANAGER
- CASHIER
- SALES_MANAGER
- ACCOUNTANT
- PURCHASE_MANAGER
- WAREHOUSE_MANAGER
- CUSTOMER

## API

- `GET /` - service status
- `GET /api/v1/health` - health check
- `POST /api/v1/auth/login` - login
- `POST /api/v1/auth/logout` - logout
- `POST /api/v1/auth/register` - admin-only registration
- `GET /api/v1/auth/me` - current authenticated user

## Development

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

Prisma setup:

```bash
npm run db:generate
npm run db:migrate
```
