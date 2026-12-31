# Integrated Retail — Database Architecture

Milestone 2: Core Database Architecture + Multi-Tenant Database Foundation.

Stack: Node.js, Express 5, TypeScript strict, PostgreSQL 19, Prisma ORM 7.10, Redis (application cache/readiness), BullMQ (worker).

## 1. Architecture overview

The backend is a modular monolith with a shared-database, shared-schema multi-tenant model. Every tenant-owned row carries `organizationId`. Parent/child links use composite foreign keys `(id, organizationId)` so a child cannot reference a parent from another organization at the database level.

The schema is split across `prisma/models/*.prisma`. Prisma 7 loads the directory from `prisma.config.ts`. Generated Client output lives outside the schema in `src/generated/prisma`.

Core flows:

- POS and e-commerce share products, variants, inventory, customers, organizations, branches, and users.
- Inventory movements and balances are warehouse/variant scoped.
- Orders, payments, refunds, shipments, and returns are organization scoped and branch/customer scoped where applicable.
- Purchasing vendors and purchase orders are organization scoped; goods receipts are warehouse scoped.
- RBAC uses global permission keys and organization-scoped roles. Membership and role/branch assignments are explicit join rows.

### Tenant boundaries

- `Organization` is the tenant.
- `Branch` belongs to exactly one organization.
- `User` is global (a person can log in and belong to multiple organizations).
- `OrganizationMember` is the membership link, unique per `(organizationId, userId)`.
- `OrganizationMemberRole` assigns organization roles.
- `OrganizationMemberBranch` grants branch access. A member can have multiple branches.
- Ownership is expressed through membership and the `ADMIN` role, not a separate owner column.

## 2. Core entities and relationships

```mermaid
erDiagram
    ORGANIZATION ||--o{ ORGANIZATION_MEMBER : has
    ORGANIZATION ||--o{ BRANCH : has
    ORGANIZATION ||--o{ ROLE : has
    ORGANIZATION ||--o{ ORGANIZATION_MEMBER_ROLE : owns
    ORGANIZATION ||--o{ ORGANIZATION_MEMBER_BRANCH : owns
    ORGANIZATION ||--o{ PRODUCT : owns
    ORGANIZATION ||--o{ CATEGORY : owns
    ORGANIZATION ||--o{ BRAND : owns
    ORGANIZATION ||--o{ CUSTOMER : owns
    ORGANIZATION ||--o{ ORDER : owns
    ORGANIZATION ||--o{ PAYMENT : owns
    ORGANIZATION ||--o{ REFUND : owns
    ORGANIZATION ||--o{ VENDOR : owns
    ORGANIZATION ||--o{ PURCHASE_ORDER : owns
    ORGANIZATION ||--o{ WAREHOUSE : owns
    ORGANIZATION ||--o{ INVENTORY_BALANCE : owns
    ORGANIZATION ||--o{ INVENTORY_MOVEMENT : owns
    ORGANIZATION ||--o{ STOCK_RESERVATION : owns
    ORGANIZATION ||--o{ SHIPMENT : owns
    ORGANIZATION ||--o{ CASH_SESSION : owns
    ORGANIZATION ||--o{ SALES_RETURN : owns
    ORGANIZATION ||--o{ AUDIT_LOG : owns
    ORGANIZATION ||--o{ IDEMPOTENCY_RECORD : owns
    ORGANIZATION ||--o{ OUTBOX_EVENT : owns
    ORGANIZATION ||--o{ WEBHOOK_EVENT : owns

    USER ||--o{ ORGANIZATION_MEMBER : belongs_to
    USER ||--o{ SESSION : has
    USER ||--o{ INVENTORY_MOVEMENT : creates
    USER ||--o{ ORDER : creates
    USER ||--o{ CASH_SESSION : opens
    USER ||--o{ AUDIT_LOG : acts_on

    ORGANIZATION_MEMBER ||--o{ ORGANIZATION_MEMBER_ROLE : has
    ROLE ||--o{ ORGANIZATION_MEMBER_ROLE : assigns
    ORGANIZATION_MEMBER ||--o{ ORGANIZATION_MEMBER_BRANCH : has
    BRANCH ||--o{ ORGANIZATION_MEMBER_BRANCH : grants

    ROLE ||--o{ ROLE_PERMISSION : has
    PERMISSION ||--o{ ROLE_PERMISSION : grants

    CATEGORY ||--o{ PRODUCT : classifies
    BRAND ||--o{ PRODUCT : owns
    PRODUCT ||--o{ PRODUCT_VARIANT : has
    PRODUCT ||--o{ PRODUCT_IMAGE : has
    PRODUCT_VARIANT ||--o{ INVENTORY_BALANCE : has
    PRODUCT_VARIANT ||--o{ INVENTORY_MOVEMENT : tracks
    PRODUCT_VARIANT ||--o{ STOCK_RESERVATION : reserves
    PRODUCT_VARIANT ||--o{ ORDER_ITEM : appears_in
    PRODUCT_VARIANT ||--o{ PURCHASE_ORDER_ITEM : ordered_as
    PRODUCT_VARIANT ||--o{ GOODS_RECEIPT_ITEM : received_as
    PRODUCT_VARIANT ||--o{ SALES_RETURN_ITEM : returned_as

    BRANCH ||--o{ WAREHOUSE : contains
    BRANCH ||--o{ ORDER : serves
    BRANCH ||--o{ PURCHASE_ORDER : receives_at
    BRANCH ||--o{ CASH_SESSION : operates
    BRANCH ||--o{ SHIPMENT : dispatches

    CUSTOMER ||--o{ CUSTOMER_ADDRESS : has
    CUSTOMER ||--o{ ORDER : places

    ORDER ||--o{ ORDER_ITEM : contains
    ORDER ||--o{ PAYMENT : paid_by
    ORDER ||--o{ STOCK_RESERVATION : reserves
    ORDER ||--o{ SHIPMENT : ships_via
    ORDER ||--o{ SALES_RETURN : returned_by
    CASH_SESSION ||--o{ ORDER : closes

    PAYMENT ||--o{ REFUND : refunded_by

    PURCHASE_ORDER ||--o{ PURCHASE_ORDER_ITEM : contains
    PURCHASE_ORDER ||--o{ GOODS_RECEIPT : received_by
    WAREHOUSE ||--o{ GOODS_RECEIPT : receives
    GOODS_RECEIPT ||--o{ GOODS_RECEIPT_ITEM : contains

    SALES_RETURN ||--o{ SALES_RETURN_ITEM : contains
    ORDER_ITEM ||--o{ SALES_RETURN_ITEM : returned_as
```

Important composite relationships are enforced by PostgreSQL foreign keys:

- `products.category_id, organization_id -> categories(id, organization_id)`
- `products.brand_id, organization_id -> brands(id, organization_id)`
- `orders.branch_id, organization_id -> branches(id, organization_id)`
- `orders.customer_id, organization_id -> customers(id, organization_id)`
- `orders.cash_session_id, organization_id -> cash_sessions(id, organization_id)`
- `order_items.order_id, organization_id -> orders(id, organization_id)`
- `order_items.variant_id, organization_id -> product_variants(id, organization_id)`
- `payments.order_id, organization_id -> orders(id, organization_id)`
- `refunds.payment_id, organization_id -> payments(id, organization_id)`
- `inventory_balances.warehouse_id/variant_id, organization_id -> warehouses/product_variants(id, organization_id)`
- `inventory_movements.warehouse_id/variant_id, organization_id -> warehouses/product_variants(id, organization_id)`
- `stock_reservations.order_id/warehouse_id/variant_id, organization_id -> orders/warehouses/product_variants(id, organization_id)`
- `purchase_orders.branch_id/vendor_id, organization_id -> branches/vendors(id, organization_id)`
- `purchase_order_items.purchase_order_id/variant_id, organization_id -> purchase_orders/product_variants(id, organization_id)`
- `goods_receipts.purchase_order_id/warehouse_id, organization_id -> purchase_orders/warehouses(id, organization_id)`
- `goods_receipt_items.goods_receipt_id/variant_id, organization_id -> goods_receipts/product_variants(id, organization_id)`
- `shipments.order_id/branch_id, organization_id -> orders/branches(id, organization_id)`
- `sales_returns.order_id, organization_id -> orders(id, organization_id)`
- `sales_return_items.sales_return_id/order_item_id/variant_id, organization_id -> sales_returns/order_items/product_variants(id, organization_id)`
- `organization_member_roles.member_id/role_id, organization_id -> organization_members/roles(id, organization_id)`
- `organization_member_branches.member_id/branch_id, organization_id -> organization_members/branches(id, organization_id)`
- `categories.parent_id, organization_id -> categories(id, organization_id)`

Optional parent keys are nullable. PostgreSQL `MATCH SIMPLE` composite foreign keys are not checked when any FK column is NULL, so optional links can be NULL while populated links must match the organization.

## 3. Multi-tenancy strategy

### Tenant identity

The authenticated server-side request is the only source of `organizationId` and `userId`. Client-supplied organization IDs must never be trusted. In this milestone, no authentication module is implemented; `TenantContext` is prepared for the Authentication milestone.

### Tenant-owned columns

Every business table has a non-null `organizationId` except global identity/session data (`User`, `Session`), the global permission catalog (`Permission`), the global `SystemSetting` table, and `RolePermission`, whose tenant scope is derived from its organization-scoped `Role`. Child tables that previously lacked it now include it: `customer_addresses`, `product_images`, `order_items`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `sales_return_items`, plus the new membership/branch joins.

### Branch isolation

`OrganizationMemberBranch` is the source of authorized branch IDs. A branch-scoped request must check the authenticated user's membership and branch assignments before querying or writing branch data. The database enforces that branch rows belong to the same organization, but it cannot know which branches a user may access; that requires application authorization.

### Enforcement layers

1. Database composite foreign keys reject cross-tenant parent/child links.
2. Unique constraints are tenant-aware for branch codes, role codes/names, membership, product slugs/SKUs, customer phones, etc.
3. Application services must derive tenant/branch context from the authenticated session and scope every query.
4. Raw SQL must be reviewed and must not bypass authorization; use a restricted database role and explicit `WHERE organization_id = ...` predicates.
5. Future PostgreSQL Row-Level Security (RLS) can add a database-side backstop.

### RLS considerations

RLS is not enabled yet. When enabled:

- Set a session variable such as `app.current_org_id` and `app.current_branch_ids` per request/transaction.
- Enable RLS on tenant tables with policies using `current_setting('app.current_org_id', true)`.
- Use `FORCE ROW LEVEL SECURITY` and a non-owner application role.
- Keep migrations/seed/bootstrap in a separate privileged role.
- Be aware that Prisma connects as one database user; RLS policies must be tested with that role.
- Composite FKs do not replace RLS; they enforce parent/tenant consistency, not row visibility.
- Soft-deleted rows, migrations, and background workers need explicit tenant context.

## 4. Prisma 7 configuration and Client lifecycle

- `prisma/schema.prisma` is the entry point; domain models live in `prisma/models/`.
- `prisma.config.ts` sets the schema directory, migrations path, seed command, and PostgreSQL datasource URL from `DATABASE_URL`.
- Generator: `prisma-client` with output `../src/generated/prisma`.
- Datasource provider: `postgresql`.
- Driver adapter: `@prisma/adapter-pg` (`PrismaPg`) with a `pg` pool.
- `src/common/database/prisma.ts` exports one reusable Prisma Client per process. In development it is attached to `globalThis` to survive hot reload; production creates one instance.
- Pool settings come from `PG_POOL_MAX`, `PG_CONNECTION_TIMEOUT_MS`, and `PG_IDLE_TIMEOUT_MS`.
- Query logging is opt-in with `PRISMA_LOG_QUERIES=true`; default logs are warnings/errors.
- `service.ts` connects at startup, handles `SIGTERM`/`SIGINT`, closes the HTTP server, disconnects Prisma, and closes Redis with a 10-second forced-exit fallback.
- The worker uses a dedicated BullMQ Redis connection with `maxRetriesPerRequest: null`; it does not reuse the application cache client.
- `src/common/redis/client.ts` is a lazy ioredis singleton with a configurable key prefix, bounded retries, error logging, and graceful disconnect. Application caching/rate limiting is intentionally not implemented yet.
- Prisma migrations are never applied through `db push` in the normal workflow.

## 5. Tenant context conventions

```ts
export interface TenantContext {
  organizationId: string;
  userId: string;
  branchIds: string[];
}

export function hasBranchAccess(context: TenantContext, branchId: string): boolean {
  return context.branchIds.includes(branchId);
}
```

Conventions:

- Build `TenantContext` only after authentication/authorization, from trusted server-side data.
- `branchIds` is an explicit allowlist. An empty array means no branch access; organization-wide access must be expanded to all authorized branch IDs server-side. Do not use empty as a wildcard.
- Never accept `organizationId` or `branchId` from a request body/query as the tenant source. Use them only to narrow an already authorized context.
- Create tenant-owned rows with the context organization/branch IDs.
- Update/delete with a tenant filter in the same operation (`where: { id, organizationId }`, plus branch authorization when required).
- Unique lookups must include tenant keys where the uniqueness is tenant-scoped.
- Do not implement isolation as a Prisma extension alone. The extension/middleware is an application convenience; composite constraints and authorization remain authoritative.
- `hasBranchAccess` is a small helper; map denial to the application's standard 403/404 response.

## 6. Data standards

### Identifiers and timestamps

- Primary keys are UUID-formatted strings generated by Prisma (`@default(uuid())`), stored as PostgreSQL `TEXT` for portability with the existing schema. Raw SQL inserts must supply IDs or use an equivalent default.
- All operational models use `createdAt` and `updatedAt` where mutable. Audit logs are append-only and intentionally have no `updatedAt`.
- `SystemSetting.key` is a natural text key, not a UUID.
- No `deletedAt` columns were added. Financial records are not soft-deleted in this milestone.

### Money and quantities

- Monetary values use Prisma `Decimal` mapped to PostgreSQL `NUMERIC/DECIMAL`: prices, costs, totals, credits, refunds, and limits use `DECIMAL(14,2)`.
- Quantities use `DECIMAL(14,3)` where fractional units/lots are possible.
- Never use `Float`/`REAL` for money.
- Currency is a 3-character code; organization defaults are `BDT`, country `BD`, timezone `Asia/Dhaka`.
- Order/purchase totals are snapshotted on the transaction; line items retain price/cost snapshots.
- Monetary totals should be validated in application code and reconciled by reports; the schema enforces types and constraints, not arithmetic.

### Enums and status

- Organization status: `ACTIVE`, `SUSPENDED`, `CLOSED`.
- Branch status: `ACTIVE`, `INACTIVE`, `CLOSED`.
- Business types: `RETAIL`, `WHOLESALE`, `ECOMMERCE`, `HYBRID`, `OTHER`.
- Other statuses/enums are preserved from the existing schema and extended only where needed.
- Membership status: `INVITED`, `ACTIVE`, `SUSPENDED`.
- Roles are organization-scoped. Permission keys are global and unique.

### Nullable fields

- Optional nullable fields are limited to genuinely optional data: descriptions, alternate contact info, parent categories, brands, customers on orders, branches on shipments/warehouses, payment provider references, refund processing timestamps, and audit actor.
- Parent references that are optional use nullable FK columns; composite FKs use `MATCH SIMPLE` semantics.
- `Order.createdById`, `InventoryMovement.createdById`, and `AuditLog.actorId` are nullable because a user can be deleted/anonymized; the audit trail remains via the action/entity data.

## 7. Indexing strategy

Indexes are deliberately targeted. Every index supports a named access path; column order follows equality filters first, then range/sort columns.

| Index | Query supported | Why this column order | Write cost |
| --- | --- | --- | --- |
| `organizations(status, createdAt)` | List active/suspended organizations by creation time | Equality on status, then chronological range/sort | Low; org creation/update |
| `branches(organization_id, status)` | List branches in a tenant | Tenant equality first; status filter | Low |
| `organization_members(organization_id, status)` and `(user_id, status)` | Tenant membership lists; user's organizations/memberships | Tenant/user equality first; status | Low |
| `organization_member_roles(role_id)`, `(organization_id)` | Resolve permissions by role; list role assignments | Role/tenant lookup | Low |
| `organization_member_branches(branch_id)`, `(organization_id)` | Resolve a member's branches; list members for a branch | Branch/tenant equality | Low |
| `roles(organization_id)`, unique `(organization_id, code/name)` | Load roles; enforce tenant-local role identity | Tenant equality first | Low |
| `products(organization_id, status, createdAt)` | Catalog/list active products newest first | Tenant/status equality, then time | Medium; product writes |
| `products(organization_id, category_id, status)` | Category catalog | Tenant/category equality, status | Medium |
| `products(organization_id, brand_id)` | Brand-filtered catalog | Tenant/brand equality | Low |
| `product_variants(organization_id, product_id, is_active)` | Variants for a product/tenant | Tenant/product equality, active flag | Medium; variant writes |
| `product_variants(organization_id, selling_price)` | Price-range/list queries | Tenant equality first, then price | Low |
| `product_images(organization_id, product_id, sort_order)` | Ordered gallery for a product | Tenant/product equality, sort | Low |
| `customers(organization_id, name/email/created_at)` | Customer search/list by tenant | Tenant equality first, then lookup/sort | Medium |
| `customer_addresses(organization_id, customer_id, is_default)` | Addresses/default address for a customer | Tenant/customer equality, default flag | Low |
| `orders(organization_id, status, createdAt)` | Tenant order lists by status/recency | Tenant/status equality, time | Medium; order writes |
| `orders(organization_id, source, createdAt)` | Channel reports/lists | Tenant/channel equality, time | Medium |
| `orders(organization_id, createdAt)` | Recent-order/dashboard queries | Tenant equality, time | Medium |
| `orders(branch_id, status, createdAt)` | Branch order boards | Branch/status equality, time | Medium |
| `orders(customer_id, createdAt)` | Customer order history | Customer equality, time | Medium |
| `order_items(order_id)`, `(variant_id)`, `(organization_id, variant_id)` | Line items by order; sales by variant/tenant | Order/variant/tenant lookups | Medium; item writes |
| `cash_sessions(organization_id, branch_id, status)`, `(user_id, opened_at)` | Open/closed sessions; user history | Tenant/branch or user equality, status/time | Medium |
| `payments(organization_id, status, createdAt)`, `(organization_id, order_id)`, `(organization_id, paid_at)` | Payment lists, order payment lookup, receipts | Tenant equality first, then purpose | Medium; payment writes |
| `payments(order_id, status)`, `(provider, provider_reference)` | Order payment status; provider reconciliation | Order/provider lookups | Low |
| `refunds(organization_id, status, createdAt)`, `(organization_id, payment_id)`, `(payment_id)` | Refund lists and payment refunds | Tenant/payment equality | Low |
| `webhook_events(organization_id, status, received_at)` | Process/replay webhook queue per tenant | Tenant/status equality, time | Low |
| `inventory_movements(organization_id, createdAt)`, `(organization_id, warehouse_id, createdAt)`, `(warehouse_id, variant_id, createdAt)` | Ledger by tenant/warehouse/variant | Tenant/warehouse equality first, then time; variant ledger | Medium; every movement writes |
| `inventory_balances(organization_id, variant_id)` plus unique `(warehouse_id, variant_id)` | Stock on hand by tenant/variant; unique stock row | Tenant/variant lookup; warehouse/variant uniqueness | Medium; stock writes |
| `stock_reservations(organization_id, order_id, status)`, `(organization_id, variant_id, status)`, `(status, expires_at)` | Order reservations; available stock; expiry sweep | Tenant/order or tenant/variant equality; global expiry scan | Medium; reservation writes |
| `purchase_orders(organization_id, status, createdAt)`, `(organization_id, branch_id, createdAt)`, `(vendor_id, createdAt)` | Purchase lists by tenant/branch/vendor | Tenant equality first, then branch/vendor/time | Medium |
| `purchase_order_items(purchase_order_id)`, `(variant_id)`, `(organization_id, variant_id)` | Order lines; variant purchasing | Parent/variant/tenant lookups | Low |
| `goods_receipts(organization_id, received_at)`, `(purchase_order_id, received_at)` | Receipts by tenant/PO | Tenant/PO equality, time | Medium |
| `goods_receipt_items(goods_receipt_id)`, `(organization_id, variant_id)` | Receipt lines; variant receipts | Parent/tenant/variant lookups | Low |
| `shipments(organization_id, status, createdAt)`, `(order_id)`, `(organization_id, order_id)` | Shipment boards/order tracking | Tenant/status or order equality | Low |
| `vendors(organization_id, name)`, `(organization_id, is_active)` | Vendor lists/search | Tenant equality first | Low |
| `sales_returns(organization_id, status, createdAt)`, `(order_id)` | Return lists/order history | Tenant/status or order equality | Medium |
| `sales_return_items(sales_return_id)`, `(order_item_id)`, `(organization_id, variant_id)` | Return lines/variant returns | Parent/tenant/variant lookups | Low |
| `idempotency_records(expires_at)` plus unique `(organization_id, scope, key)` | Expiry cleanup; idempotent requests | Time cleanup; tenant/scope/key uniqueness | Low |
| `outbox_events(status, available_at)` plus `(organization_id, aggregate_type, aggregate_id)` | Poll pending events; tenant aggregate lookup | Status/time for workers; tenant/aggregate | Low |
| `audit_logs(organization_id, createdAt)`, `(organization_id, entity_type, entity_id)`, `(actor_id, createdAt)` | Audit timeline/entity/actor | Tenant equality first, then entity/actor/time | Low; append-heavy |
| `users(status, createdAt)`, `users(email unique)` | User lists/login lookup | Status/time; unique login | Low |
| `sessions(user_id, expires_at)`, `(expires_at)` | Session lookup/cleanup | User/time; global expiry | Low |
| `system_settings(key primary key)` | Global config lookup | Natural key | Minimal |

Notes:

- PostgreSQL does not automatically index every foreign key in the way some expectations assume; the explicit indexes above cover the important lookup paths.
- Composite indexes are not duplicates of their leading column's single-column index when the leading column is the tenant/foreign key. For example, `(organization_id, status, createdAt)` can serve tenant + status filters and tenant + time scans.
- Indexes add write amplification and storage. They were added for documented POS/order/inventory/e-commerce query patterns, not for every column.
- If soft deletion is introduced, add partial indexes such as `(organization_id, status) WHERE deleted_at IS NULL` instead of indexing `deleted_at` on every row. If full-text search is required, add PostgreSQL GIN indexes in a targeted migration. These are not currently needed.
- `id, organization_id` unique indexes exist on parent tables that are targets of composite foreign keys; they are required by the database constraints, not optional optimization.

## 8. Unique constraints and tenant scoping

- `organizations.slug` globally unique.
- `branches(organization_id, code)` unique; the same code is allowed in another tenant.
- `organization_members(organization_id, user_id)` unique.
- `roles(organization_id, code)` and `(organization_id, name)` unique. The same role name/code can exist in different organizations.
- `permissions.code` globally unique.
- `role_permissions(role_id, permission_id)` composite primary key; duplicate links are rejected.
- `organization_member_roles(member_id, role_id)` unique.
- `organization_member_branches(member_id, branch_id)` unique.
- `products(organization_id, slug)` unique.
- `product_variants(organization_id, sku)` and `(organization_id, barcode)` unique; multiple NULL barcodes are allowed by PostgreSQL.
- `customers(organization_id, phone)` unique.
- `orders(organization_id, order_number)` unique.
- `payments(organization_id, idempotency_key)` unique; multiple NULL keys are allowed.
- `purchase_orders(organization_id, purchase_number)` unique.
- `goods_receipts(warehouse_id, receipt_number)` unique.
- `sales_returns(organization_id, return_number)` unique.
- `idempotency_records(organization_id, scope, key)` unique.
- `webhook_events(provider, provider_event_id)` unique.
- `inventory_balances(warehouse_id, variant_id)` unique.
- Composite unique `(id, organization_id)` exists on parent tables that are targets of composite foreign keys.

Cross-tenant invalid links are rejected by composite foreign keys before application logic can commit. The database does not rely on application filters alone.

## 9. Delete behavior

Financial and operational records are not soft-deleted and are not hard-deleted casually. Parent deletion is restricted when children exist.

Relationship | Action | Rationale
--- | --- | ---
Organization -> domain records | `RESTRICT` | Blocks hard deletion of a tenant with financial/operational history; archival must be an application-level process.
Branch -> warehouses/orders/purchase orders/cash sessions/shipments | `RESTRICT` | Preserves operational/financial history; deactivate/archive instead.
Customer -> orders | `RESTRICT` | Order history must remain intact; deactivate customers.
Product -> variants/images | `CASCADE` | Owned catalog data.
Product -> category/brand | `RESTRICT` | Prevents orphaned/misdirected catalog links; reassign before deletion.
Order -> order items | `CASCADE` | Owned line items.
Order -> payments/reservations/shipments/returns | `RESTRICT` | Financial/operational history.
Payment -> refunds | `RESTRICT` | Refund history.
Order item -> sales return items | `RESTRICT` | Return history.
Sales return -> return items | `CASCADE` | Owned return lines.
Purchase order -> items | `CASCADE` | Owned lines.
Purchase order -> goods receipts | `RESTRICT` | Receipt history.
Goods receipt -> items | `CASCADE` | Owned lines.
Warehouse -> balances/movements/reservations/goods receipts | `RESTRICT` | Inventory/receipt history.
Product variant -> balances/movements/reservations/order/purchase/goods/return links | `RESTRICT` | Stock and transaction history.
User -> sessions/memberships | `CASCADE` | Auth/identity rows owned by the user.
User -> inventory movements/orders/cash sessions/audit logs | `SET NULL` for creator/actor; cash sessions currently `RESTRICT` | Preserve audit/transaction context where possible.
Organization membership -> member roles/branch assignments | `CASCADE` | Owned assignment rows.
Role/permission links | Role `CASCADE`; permission `RESTRICT` | Remove role links when a role is deleted; block deleting a permission in use.
Audit log -> actor | `SET NULL` | Audit row survives actor deletion.

Operational guidance: archive/close organizations and branches at the application layer; do not issue hard deletes for financial data. The database enforces the restrictive actions; it does not implement soft deletion.

## 10. Migration workflow

Current migration:

- `prisma/migrations/20261231054742_core_database_architecture/migration.sql`

Expected workflow:

```bash
npx prisma format
npx prisma validate
npx prisma generate
npx prisma migrate dev --name <change_name>
# inspect the generated SQL
npx prisma migrate deploy
```

Rules:

- Use migrations, not `db push`, as the normal strategy.
- Review generated SQL for destructive operations (`DROP`, type changes, backfills) before applying.
- Take a backup/restore point before production migrations.
- Never run `migrate reset` against a database with important data.
- Use a dedicated test database for destructive/integrity tests; the test setup refuses a database name not ending in `_test`.
- Apply pending migrations in CI/staging with `prisma migrate deploy`; do not drift production with ad SQL.
- Reproducibility is verified by applying migrations twice in the test database and by the migration test.

## 11. Seed workflow

`prisma/seed.ts` is development-only and idempotent.

Seeded data:

- Global permission definitions (organization, member, role, branch, product, category, brand, inventory, warehouse, customer, order, payment, return, purchase, vendor, shipment, cash, report, audit, settings).
- System settings: app name, default currency `BDT`, timezone `Asia/Dhaka`, country `BD`.
- Development organization `integrated-retail-dev` with BDT/Asia/Dhaka/BD/RETAIL defaults.
- Development branch `MAIN`.
- System roles: `ADMIN`, `SUPER_ADMIN`, `BRANCH_MANAGER`, `CASHIER`, `SALES_MANAGER`, `ACCOUNTANT`, `PURCHASE_MANAGER`, `WAREHOUSE_MANAGER`.
- Role-permission mappings.

Test user behavior:

- Created only when both `SEED_TEST_USER` and `SEED_TEST_PASSWORD` are set.
- Password must be at least 12 characters; it is hashed with Argon2id.
- The password is never hardcoded. If the user already exists, the seed does not overwrite the password.
- The test user receives `ADMIN` and the main branch, not `SUPER_ADMIN`.
- Without both variables, no test user/membership is created.
- Re-running uses upserts and does not duplicate permissions, roles, role permissions, organization/branch, memberships, assignments, or settings.

Run:

```bash
SEED_TEST_USER=owner@dev.local \
SEED_TEST_PASSWORD='...' \
npm run db:seed
```

Keep seed data out of production bootstrap. Production provisioning should use a separate, audited procedure with real credentials and no shared development passwords.

## 12. Tests

Automated tests use `retail_platform_test` and run migrations via `prisma migrate deploy`.

Coverage:

- Organization creation and Bangladesh defaults.
- Branch creation and tenant-scoped branch codes.
- Membership, role, and branch assignment creation.
- Duplicate membership rejection.
- Duplicate branch code rejection within a tenant and allowed across tenants.
- Product/variant organization integrity.
- Parent delete restrictions for customers, branches, and organizations with orders.
- Cross-tenant product, order, order item, payment, inventory balance, reservation, role assignment, and branch assignment rejection.
- Permission/role relationship integrity, duplicate links, duplicate permission codes, and tenant-local role names.
- Prisma connectivity.
- Migration deploy reproducibility.
- Seed idempotency, ADMIN/branch assignment, and no SUPER_ADMIN assignment.

Run:

```bash
export TEST_DATABASE_URL='postgresql://.../retail_platform_test?schema=public'
npm test
```

The test guard refuses a database URL whose database name does not end in `_test`.

## 13. Limitations and future work

- RLS is not enabled; isolation relies on composite FKs, unique constraints, and application authorization. Add RLS as a defense-in-depth layer before high-risk multi-tenant exposure.
- Prisma is not automatically scoped by organization. Every service/query must be reviewed; consider a service-level tenant repository or Prisma middleware after authentication, but do not rely on it alone.
- `User` is global, so `createdBy`/`actor` references cannot carry organization composite FKs. These are intentional identity references; application code must ensure the actor belonged to the tenant.
- Optional nullable parent columns use PostgreSQL `MATCH SIMPLE`: a NULL optional key skips the composite check. Populated keys are enforced.
- IDs are UUID-formatted `TEXT` produced by Prisma. Native PostgreSQL `uuid` columns would require annotating every FK and casting existing data; not done in this milestone.
- No soft deletion or archival columns exist. Hard deletes are blocked for parents with children; archival must be designed later.
- Redis is wired as a lazy singleton and BullMQ uses a dedicated connection, but application caching, distributed rate limiting, and queue producers are not implemented yet.
- The BullMQ worker currently contains a placeholder processor and no queue producers.
- Authentication, authorization middleware, POS, inventory, orders, payments, purchasing, and e-commerce APIs are out of scope for this milestone.
- Large monetary values are limited by `DECIMAL(14,2)`; increase precision deliberately with a reviewed migration if higher-value instruments are introduced.
- Database connection failures are fail-fast at service startup; per-query retries belong in the application/resilience layer.