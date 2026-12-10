# CarrierLoop TMS Developer & Architecture Guide

Welcome to the **CarrierLoop Transportation Management System (TMS)**. This guide provides an in-depth explanation of the system's architecture, data model, multi-tenancy isolation model, core domain lifecycles, and local development guidelines.

---

## 1. System Architecture Overview

The system follows a decoupled client-server architecture:

```mermaid
graph TD
    subgraph Frontend [React 18 SPA]
        A[Vite App] --> B[AppContext]
        B --> C[Socket.IO Client]
        B --> D[REST Client api.js]
    end

    subgraph Backend [Node.js Express App]
        E[Express Router] --> F[Auth & Tenant Middleware]
        F --> G[Feature Modules]
        G --> H[AsyncLocalStorage Context]
        G --> I[Socket.IO Server]
    end

    subgraph Database [PostgreSQL 14+]
        J[(Postgres Engine)]
        H -->|Switch Role & Set Config| J
        J -->|Enforce Row Level Security| K[Tenant Isolated Data]
    end

    D -->|HTTPS Request| E
    C <-->|WebSockets| I
```

### Core Technologies
* **Frontend:** React 18 SPA, bundled using Vite, styled via vanilla CSS variables (`styles.css`). Leaflet is used for mapping (`FleetMapPage`), and React Three Fiber is used for landing page visuals.
* **Backend:** Node.js, Express, PostgreSQL node client (`pg`), Node-Canvas (`@napi-rs/canvas`), and Tesseract.js (for OCR text parsing).
* **Communication:** REST APIs for standard CRUD actions, and Socket.IO for broadcasting state mutations (real-time UI updates).

---

## 2. Multi-Tenancy & Row-Level Security (RLS)

The TMS is designed as a multi-tenant Software-as-a-Service (SaaS) platform branded as **CarrierLoop**. The system enforces data isolation at the database layer using PostgreSQL Row-Level Security.

### The Tenant Context Flow

1. **Authentication:** When a user logs in, their JWT token contains their `organization_id` (representing their tenant).
2. **Context Binding:** The `authenticate` middleware (`backend/src/middleware/auth.js`) resolves the user profile and binds the `organization_id` to `AsyncLocalStorage` (`tenantStorage` in `backend/src/db/pool.js`).
3. **Database Query Execution:** Every query executed via `query()` or `withTransaction()` in `pool.js` hooks into the active tenant context:
   * It acquires a client connection.
   * It switches the PostgreSQL role to `tms_app_role` (since Postgres superusers bypass RLS).
   * It sets a local session configuration parameter:
     ```sql
     SELECT set_config('app.current_tenant', 'tenant_uuid_here', false);
     ```
   * The RLS policies on each table intercept the query, ensuring the database only returns rows where `organization_id` matches the active tenant.
   * Upon completion, the connection resets the role and session variables before returning to the pool.

### Bypass Context
For public-facing features (such as public load tracking or driver job applications), routes use the `bypassTenant` middleware. This sets `app.bypass_tenant` to `'true'`, allowing cross-tenant lookups for specific shipment tokens.

---

## 3. Core Domain Lifecycles

### 3.1. The Load Lifecycle

A **Load** represents a freight order from a broker or shipper. It progresses through a strictly defined set of stages:

```mermaid
stateDiagram-v2
    [*] --> Booked
    Booked --> GoingToPickup : Dispatcher assigns driver
    GoingToPickup --> AtPickup
    AtPickup --> ManifestPending : Driver check-in
    ManifestPending --> EntryPending : Cross-border customs
    EntryPending --> InYard
    InYard --> GoingToDelivery
    GoingToDelivery --> AtDelivery
    AtDelivery --> Delivered : Unloaded & POD uploaded
    Delivered --> Invoiced : Billing generated
    Invoiced --> [*]
    
    Booked --> Cancelled : Load cancelled
    GoingToPickup --> Cancelled
```

#### Mid-Load Exceptions:
* **Trailer Switch:** If a trailer breaks down, dispatchers can swap trailers mid-transit. The system logs the historical swap and the reason for audit purposes.
* **Relay Handoff:** In cross-border relay operations, a local driver picks up a load, drops the trailer in a border yard, and a cross-border driver hooks up to finish the delivery. The `/relay-handoff` API splits the load assignment cleanly while maintaining history.

### 3.2. Trips & Dispatch Workspace

A **Trip** coordinates the physical execution of a load by mapping a driver, truck, and trailer to a route.
* Multiple loads can be consolidated into a single Trip (e.g., LTL - Less Than Truckload).
* Odometer readings, fuel logs, and driver check-in timestamps are captured under the Trip.
* Completed trips feed directly into the **Driver Payroll** module, calculating driver pay based on miles (`per_mile`), flat rate (`flat`), or load revenue percentage (`percentage`).

### 3.3. Billing & Accounts Receivable (AR)

* **Invoice Generation:** Once a load is marked `Delivered`, the billing department generates an invoice. Due dates are computed dynamically based on the customer’s payment terms (e.g., Net 30, Net 60).
* **AR Aging Summary:** The system aggregates unpaid invoices into aging buckets (0-30, 31-60, 61-90, and 90+ days) to track outstanding revenue.
* **Customer YTD Revenue:** Every payment received updates the Customer's Year-to-Date (YTD) revenue and decrements their outstanding balance in real-time.

---

## 4. Real-Time Sync & WebSockets

To keep dispatchers and accountants in sync, the application uses Socket.IO:

* Any database mutation (insert/update/delete) in backend controllers broadcasts a `DATA_UPDATED` event:
  ```javascript
  io.emit("DATA_UPDATED", { module: "loads", action: "update" });
  ```
* The frontend Socket client listens for these events and triggers a state refresh for active panels, providing a real-time collaborative workspace without manual page reloads.

---

## 5. Development Guidelines

### 5.1. Database Migrations
Migrations are written in plain SQL in the `db/migrations/` directory. 
* Files are prefixed with `YYYY-MM-DD-XX-description.sql` for chronological sequencing.
* When adding a new table, **always** remember to:
  1. Add the `organization_id UUID REFERENCES organizations(id) NOT NULL DEFAULT ...` column.
  2. Enable Row-Level Security on the table:
     ```sql
     ALTER TABLE table_name ENABLE ROW LEVEL SECURITY;
     ```
  3. Grant CRUD privileges to the `tms_app_role` user.
  4. Create the tenant isolation policy on the table.

### 5.2. Running Tests
The backend contains tenant isolation integration tests. You can run these using:
```bash
cd backend
npm run test:tenant
# Or execute node src/scripts/test_tenant_isolation.js directly
```
Ensure your database is running and the credentials in `backend/.env` are correct before execution.
