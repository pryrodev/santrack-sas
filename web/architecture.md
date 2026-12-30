# Modular SaaS and Business Module Architecture

> **Purpose:** Development contract for SANTRACK, a multi-tenant SaaS built as a modular Next.js application. Business modules are independently owned domain modules inside this application. They are not separate deployments unless that direction is explicitly planned.

This document distinguishes the current database and product behavior from planned extensions. Planned fields and flows are not part of the live contract until their migrations and implementation are reviewed and applied.

---

## 1. Architecture Rules

1. **Keep platform areas separate from business modules.**
   - Platform areas such as company management, platform access, audit, billing, support, and system settings are code-backed and permission-gated. Do not store their navigation as mutable `platform_modules` rows.
   - Reusable business modules live in the global `platform_modules` catalog and are assigned to workspaces through `organization_modules`.
2. **Use stable module keys.** Existing SANTRACK keys are canonical identifiers. Keep them stable across migrations, navigation, route guards, server actions, and database rows.
3. **Keep domain ownership clear.** Each business module owns its workflows and data. Avoid reaching into another module's private UI, server functions, or tables. Cross-domain work should use an explicit exported contract, an event, or a reporting projection.
4. **Support optional modules.** Define the behavior of a module when a related module is disabled. For example, sales workflows must remain usable when inventory is not enabled; stock reservation can be omitted through an explicit capability check.
5. **Enforce access on the server.** UI visibility improves navigation but is not an authorization boundary. Route handlers, server actions, and data access must independently enforce authentication, workspace role permissions, and module entitlement where applicable.
6. **Preserve workspace data when access changes.** Disabling a module blocks its routes and writes while preserving historical records. Do not delete module keys that have workspace assignments or historical data.
7. **Keep platform roles and workspace roles separate.** Platform permissions govern SANTRACK operations. Workspace roles govern actions inside a business workspace.

---

## 2. Canonical Business Module Catalog

These keys are already used by SANTRACK and must not be renamed as part of a schema expansion:

| Canonical key | Display name | Domain scope |
| --- | --- | --- |
| `sales_management` | Sales Management | Quotes, orders, POS, returns, and sales reporting |
| `inventory_management` | Inventory Management | Products, stock, warehouses, transfers, and stocktakes |
| `customer_management` | Customer Management | Customer profiles, activity, and customer reporting |
| `purchasing` | Purchasing | Suppliers, purchase orders, receiving, and returns |
| `finance` | Finance | Accounts, income, expenses, transactions, and financial reporting |
| `workforce` | Workforce | Timesheets and staff operations |
| `loyalty` | Loyalty | Customer loyalty programs and rewards |
| `ai_intelligence` | AI Intelligence | AI assistance and business insights |
| `business_reporting` | Business Reporting | Cross-domain dashboards, scheduled reports, and analytics |

Business modules describe reusable domains. Business-specific differences belong in workspace configuration or domain adapters, not in the canonical module key or a single-business assumption.

### Inventory capability catalog

Inventory is a reusable module with a shared base and optional capabilities. A platform administrator assigns capabilities to each company; the workspace can configure the behavior of the capabilities it receives. Workspace roles still control who can use each workflow. Business-profile answers may recommend a starting set, but must not silently grant or revoke capabilities.

| Capability group | Shared behavior and examples | Ownership / rollout |
| --- | --- | --- |
| Product catalog | Items, SKU/barcode, categories, brands, descriptions, costs, prices, and one base unit | Inventory core; implemented |
| Stock balances and ledger | On-hand quantity per location and an auditable record of receipts and changes | Inventory core; implemented |
| Thresholds | Minimum stock and reorder point per item, with basic reorder suggestions | Inventory core and optional replenishment workflow implemented; lead times and demand calculations are future work |
| Stocktakes | Reconcile recorded quantities with physical counts | Optional Inventory feature; implemented |
| Transfers | Move stock between locations | Optional Inventory feature; implemented |
| Movement history | Browse the stock movement ledger | Optional Inventory feature; implemented; the ledger itself remains available to integrated workflows |
| Bulk import | Import products and opening balances from a spreadsheet | Optional Inventory feature; implemented |
| Product variants | Variant SKUs/barcodes and manual per-warehouse quantity breakdowns; sales and purchasing still transact at parent product level | Optional feature; catalog and stock breakdown implemented |
| Unit conversions | Product-specific pack sizes are validated and converted to base stock units during receiving; issuing and sales use remain future work | Optional feature; receiving flow implemented |
| Traceability | Batch/lot IDs and expiry dates are recorded on receipts; individual serials can be registered and moved through lifecycle statuses; batch deduction and recall propagation remain future work | Optional features; receiving and serial registry implemented |
| Quality handling | Place quantity on hold, removing it from available inventory; release or discard after inspection | Optional feature; hold/release workflow implemented |
| Warehouse detail | Define warehouse zones/bins and assign quantities as a bin breakdown; downstream movement reconciliation remains manual | Optional feature; bin setup and assignment implemented |
| Availability and replenishment | Basic reorder suggestions use current stock and the product reorder point. Workspace managers can also create, release, and fulfill manual stock reservations; Sales checkout integration, lead times, and demand inputs remain future work | Optional features; basic recommendations and manual reservations implemented; reservation contracts integrate with Sales and fulfillment |
| Inventory valuation | Current on-hand quantities multiplied by product current cost are available as an estimate; cost layers and accounting entries remain future work | Optional feature; basic estimate implemented; Finance owns accounting policy and journal posting |

Keep specialized workflows in their own domains. An Agriculture module should own fields, crops, planting, treatments, harvest plans, and yield records; Inventory should manage agricultural inputs as items and accept harvested output as traceable stock. A Manufacturing module should own bills of materials and work orders; Inventory should record material consumption and finished output through exported operations. Purchasing owns suppliers, purchase orders, and receiving documents. Sales owns orders and customer fulfillment.

The platform feature assignment UI must list only implemented, server-enforced capabilities as assignable. Planned capabilities can be added to the code-backed catalog as they are built, but must not appear as usable grants before their workflows, migrations, and authorization checks exist. Optional capabilities should default off when first introduced; the current four grants default on only to preserve existing workspace behavior.

---

## 3. Current Data Model and Behavior

The following describes the schema currently present in `20260809120000_platform_modules.sql` and the current application flows. Do not assume planned fields exist in the database.

### Current `platform_modules`

| Field | Current purpose |
| --- | --- |
| `module_key` | Primary key and canonical module identifier |
| `name` | Display name |
| `description` | Catalog summary |
| `category` | Display grouping |
| `default_enabled` | Whether a newly created workspace receives the module by default |
| `available` | Whether the module can be assigned to a workspace |
| `sort_order` | Catalog display order |
| `created_at` | Catalog record creation time |

Catalog records are seeded by migration. The platform module marketplace lets an authorized platform admin manage `available` and `default_enabled`, and manage workspace assignments. Module name, description, category, and ordering remain code/migration-managed.

### Current `organization_modules`

| Field | Current purpose |
| --- | --- |
| `organization_id`, `module_key` | Composite primary key identifying the workspace assignment |
| `enabled` | Whether the workspace currently has the module enabled |
| `configuration` | Workspace-specific module configuration JSON |
| `source` | Whether the last assignment came from platform defaults, owner onboarding, or an admin override |
| `assigned_by` | User who last assigned or changed the row, when applicable |
| `updated_at` | Last update time |

### Current `organization_module_features`

Platform-managed optional feature grants are stored separately from workspace module configuration. A missing company grant inherits the feature's default in `platform_module_features`; unknown feature keys default to unavailable. Only platform module administrators can change company grants; workspace members can read them for route and server-side checks.

### Current `platform_module_features`

This is the code/migration-managed catalog for feature keys under a business module. It defines each feature's name, description, sort order, and default assignment. It is distinct from per-company `organization_module_features` grants and from workspace preference JSON.

### Current `organization_business_profiles`

The owner onboarding migration adds one profile row per workspace with `business_type`, `tracks_inventory`, `uses_suppliers`, `manages_finances`, `team_size_range`, `wants_loyalty`, `completed_at`, and `updated_at`.

### Current provisioning and launcher behavior

- Platform-created companies receive currently available modules whose `default_enabled` value is true.
- Platform admins with module management permission can control `available` and `default_enabled`, and override enabled modules for an individual company. Those changes are saved to `platform_modules` or `organization_modules` and recorded in platform audit logs.
- Platform admins can assign optional Inventory features per company. Feature grants are stored in `organization_module_features`, checked by route middleware, server actions, and database functions or policies. Core product and stock access remains part of Inventory Management because Sales and Purchasing also depend on it.
- `available` controls new assignments and inclusion in new-company defaults. Making a module unavailable does not revoke an existing workspace entitlement; an admin can still remove that entitlement from the workspace assignment dialog.
- Workspace route access is based on the workspace's enabled assignment. The launcher shows enabled modules the signed-in workspace role can open, plus available modules that an authorized workspace owner/admin can manage.
- The first owner visit to an incomplete workspace enters the business profile funnel. The owner reviews and can adjust recommended available modules before the profile and assignments are saved atomically.
- Onboarding selections are recorded with `source = 'onboarding'` and the workspace owner as `assigned_by`; platform changes use `source = 'admin_override'`; default rows use `source = 'default'`.
- The catalog has no persisted lifecycle status, visibility, dependency graph, or module-specific limits.

---

## 4. Planned Data Model Extensions

These are design options for later phases. Each change requires an explicit migration; application code must not query these fields before the migration is applied.

### Possible `platform_modules` extensions

- Lifecycle status such as `draft`, `beta`, `active`, `deprecated`, and `archived`.
- Marketplace visibility such as `public`, `invite_only`, and `internal`.
- Declarative manifest or manifest version, route metadata, and icon metadata.
- Billing model and default limits, only when SANTRACK billing supports those behaviors.

### Possible `organization_modules` extensions

- An entitlement status such as `active`, `trial`, `suspended`, or `disabled` if it provides a concrete workflow beyond the current `enabled` boolean.
- Limits overrides and additional validated module configuration.

If paid module purchases are introduced, add a distinct `purchase` source only after billing and entitlement rules are designed.

### Possible dependency catalog

A `platform_module_dependencies` table may be added if module dependencies need to be managed or queried as data. It does not exist in the current schema. Until then, dependencies must be explicit in code and enforced by the module assignment workflow.

Avoid adding both a status and a boolean that can disagree. Before introducing lifecycle or entitlement status fields, define their relationship to the current `available`, `default_enabled`, and `enabled` values and include a backfill plan.

---

## 5. Planned Manifest Shape

Manifests can describe code-backed module capabilities and provide marketplace metadata. Examples use the existing SANTRACK keys. A manifest is a code-level contract first; database persistence for it is a planned extension.

```ts
export type BusinessModuleKey =
  | "sales_management"
  | "inventory_management"
  | "customer_management"
  | "purchasing"
  | "finance"
  | "workforce"
  | "loyalty"
  | "ai_intelligence"
  | "business_reporting";

export interface BusinessModuleManifest {
  key: BusinessModuleKey;
  name: string;
  category: string;
  description: string;
  routeBases: string[];
  iconKey: string;
  permissions: string[];
  dependencies?: {
    required?: BusinessModuleKey[];
    recommended?: BusinessModuleKey[];
    incompatible?: BusinessModuleKey[];
  };
  capabilitiesProvided?: string[];
  capabilitiesConsumed?: string[];
  defaultConfiguration?: Record<string, unknown>;
}
```

Do not make `routeBases`, billing metadata, dependency records, or lifecycle state database requirements until the relevant behavior and migration are approved.

---

## 6. Domain Boundaries and Integrations

| Module key | Owns | Optional integration guidance |
| --- | --- | --- |
| `sales_management` | Quotes, orders, POS, returns, receipts, and sales workflows | Uses inventory capabilities only when `inventory_management` is enabled; can still record sales without stock reservation |
| `inventory_management` | Products, catalog stock, warehouses, locations, transfers, and stocktakes | Receives explicit sales and purchasing events or calls exported contracts |
| `customer_management` | Customer profiles and customer activity | Sales and loyalty use customer contracts; define a guest-customer path when this module is disabled |
| `purchasing` | Suppliers, purchase orders, receiving, and purchase returns | Updates inventory through an explicit integration when inventory is enabled |
| `finance` | Accounts and financial transactions, including income and expenses | Receives normalized postings from other domains through explicit contracts |
| `workforce` | Staff operations and timesheets | Exposes staff and scheduling capabilities without importing other modules' internal tables |
| `loyalty` | Loyalty programs, points, and rewards | Integrates with customer and sales capabilities when available |
| `ai_intelligence` | AI assistance and insight workflows | Reads only authorized workspace data and enabled domain sources |
| `business_reporting` | Cross-domain dashboards and analytics projections | Reports partial coverage clearly when a source module is disabled |

Use events, exported domain services, or read-only projections when domains need to collaborate. Avoid direct access to another module's private tables or internal UI.

### Sales Management implementation contract

Sales Management is the shared business domain for taking, tracking, settling, and reporting sales across different kinds of businesses. POS is one sales channel inside this domain, not a separate owner of sales records.

#### Sales-owned responsibilities

- Own the sales lifecycle: order creation, line items, pricing snapshots, discounts, tax totals, order status, payment balance, settlement references, receipts, and sales returns.
- Provide the common sales workflows through POS and order-management surfaces. Workspace configuration may adapt the workflow, but must not fork the canonical order model per business type.
- Own the sales-facing policies and permissions for creating orders, viewing orders, settling payments, and processing returns. Continue to enforce workspace role permissions and the `sales_management` entitlement server-side.
- Treat customer, product, warehouse, inventory, and finance data as integrations. Sales can store stable references and the snapshots needed to preserve a historical transaction; it does not own those domains' master records.

#### Current implementation baseline

- The persisted sales core is `sales_orders` and `sales_order_items`; the current lifecycle uses `sales_status` (`draft`, `processing`, `completed`, `refunded`, `cancelled`). Payment settlement uses the existing payment account and transaction records.
- `checkout_sale` creates the order and its items, then directly reads and updates `inventory_levels` and writes `stock_movements` in the same database function. `record_sales_return` also directly updates inventory tables. These are current cross-domain couplings, not the desired long-term ownership boundary.
- POS currently reads product, price, and stock availability from Inventory-owned records. Orders and reports read sales records; finance/reporting surfaces also query sales records for their projections.
- Do not claim inventory-independent checkout is implemented today. A sales-only workspace path requires an explicit design for products and fulfillment when Inventory Management is disabled.

#### Inventory integration boundary (coordinate with the Inventory owner)

- Inventory Management owns products/catalog, warehouses, stock balances, and stock movements. Sales must not add new direct writes to those records.
- Agree on a narrow contract for product lookup/availability and stock commit/return. The contract must define the organization scope, idempotency/reference key, warehouse selection, insufficient-stock response, behavior when Inventory Management is disabled, and the transaction boundary.
- Preserve atomic sale behavior when stock is tracked: the order must not be committed as successful if its required stock operation fails. The implementation can use a database command or another server-owned integration; the contract matters more than the transport.
- Returns must distinguish a financial refund from a physical restock. A return can affect one or both domains, with explicit per-line quantities and a durable reference to the originating sale.
- The existing RPC coupling should be replaced only as a coordinated migration with the Inventory owner. Do not independently rename or alter inventory tables, RPCs, or stock semantics while that work is in progress.

#### First Sales Management delivery sequence

1. Inventory and Sales owners agree on the integration contract above and record the decision here before changing checkout or return persistence.
2. Consolidate Sales-owned contracts and server operations under `web/src/features/sales/`; route files should compose the feature rather than own business rules. Keep POS as a Sales UI entry point.
3. Make the order lifecycle and payment balance rules explicit in the sales domain and use them consistently in POS, order list/detail, and sales reporting.
4. Define workspace-level sales configuration only for actual variation points. Keep settings in `organization_modules.configuration`, validate on write, and use safe defaults for missing keys.
5. Add the chosen Inventory integration and cover sales-only workspaces, tracked-stock checkout, insufficient stock, partial/full settlement, and returns before enabling any new behavior for existing workspaces.

Items 2–5 are implementation work, not statements that these capabilities or schema fields already exist. Any schema change follows the migration checklist below.

---

## 7. Phased Marketplace, Onboarding, and Workspace Experience

### Current implementation

- Keep platform areas permission-controlled and distinct from business module catalog entries.
- Keep catalog module metadata code/migration-managed; authorized platform admins control `available` and `default_enabled` in the marketplace.
- Keep per-company module overrides restricted to authorized platform administrators and audit the changes.
- Collect business profile answers during the owner's first workspace setup, recommend available modules, and let the owner review optional selections before saving.
- Show enabled business modules in the workspace launcher; workspace roles continue to govern actions inside each module.

### Planned future phases

1. **Owner marketplace access:** Give workspace owners a module catalog for requesting or self-servicing additional modules only after billing and approval rules are defined.
2. **Lifecycle and dependency controls:** Add dependency checks and impact previews before introducing deprecation, suspension, trials, or incompatible module behavior.
3. **More profile signals:** Extend the profile and recommendation rules only when a business workflow needs those answers; gate schema changes through the migration checklist.

Business profile recommendations are distinct from platform admin overrides. A recommendation does not silently overwrite a workspace's saved assignment, and a platform override remains attributable to the platform administrator.

---

## 8. Adding a Business Module

1. Use an existing canonical key or propose a new stable key before implementation. Do not rename an existing key to match a display name.
2. Define the module's domain ownership, workspace configuration, role permissions, route bases, and optional integrations.
3. Build the module under `web/src/features/<domain>/` with domain-owned data access and UI. Keep shared primitives in shared folders only when multiple domains use them.
4. Add server-side role and entitlement checks to routes, actions, APIs, and data access. Navigation visibility alone is insufficient.
5. Seed the catalog with explicit availability and default behavior. Do not assume a new module is enabled by default.
6. Define a graceful behavior for disabled optional dependencies and preserve historical data when access is disabled.
7. Add or update tests for module-only workspaces, disabled entitlements, role restrictions, and dependency behavior when applicable.

---

## 9. Adding an Inventory Capability

1. Add a stable feature key to the code-backed Inventory capability catalog; do not use a business type as the feature key.
2. Decide whether the workflow is shared Inventory behavior or belongs to an adjacent domain such as Agriculture, Manufacturing, Sales, Purchasing, or Finance.
3. Build the complete workflow, schema, UI, and cross-domain contract before making the capability assignable in the platform admin UI.
4. Seed the capability in `platform_module_features` with `default_enabled = false`. Keep existing defaults enabled only when required to preserve a current workflow.
5. Enforce the grant in routes, server actions, and database policies or security-definer functions. Define a graceful experience when the grant is off and preserve its historical records.
6. Add explicit dependencies where needed, such as expiry tracking requiring batch/lot tracking, and reject invalid company assignments on the server.
7. Expose a capability as assignable only after its implementation and migration have been applied and verified.

---

## 10. Migration Checklist

Before applying any planned schema extension:

1. Confirm the need and field semantics against the current columns listed in Section 3; avoid duplicate or contradictory flags.
2. Write a forward migration with safe defaults, constraints, indexes, and RLS policies. Do not rewrite existing canonical module keys.
3. Define a backfill from current `available`, `default_enabled`, `enabled`, and `configuration` values to any new fields.
4. Update generated Supabase types and server-side reads/writes in the same change.
5. Verify company creation, admin overrides, workspace launcher visibility, and server entitlement enforcement against the migrated schema.
6. Document a rollback or recovery procedure before production application. Do not assume a migration is live until it has been applied and verified in the target environment.
