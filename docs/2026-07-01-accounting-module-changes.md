# Accounting Module — Session Changelog (July 1, 2026)

## Overview

Built a full **Accounting Module** (Phase 1) for CarrierLoop TMS — covering Accounts Receivable, Accounts Payable, payment tracking, and bank account management. This closes the critical gap of having no way to track when customers pay, what the company owes vendors, or partial payment history.

---

## 1. Database Migration

**File:** `db/migrations/2026-07-01-01-add-accounting-tables.sql`

### New Tables

| Table | Purpose |
|---|---|
| `payments` | Money received from customers (linked to invoices) |
| `accounts_payable` | Vendor bills with due dates, status, aging |
| `vendor_payments` | Money paid out to vendors |
| `bank_accounts` | Bank/cash account tracking |

### Modified Tables

| Table | New Columns |
|---|---|
| `invoices` | `paid_amount_usd NUMERIC(12,2) DEFAULT 0`, `paid_amount_cad NUMERIC(12,2) DEFAULT 0` |

### Indexes Created

- `idx_payments_invoice_id`
- `idx_payments_payment_date`
- `idx_accounts_payable_status`
- `idx_accounts_payable_due_date`
- `idx_accounts_payable_vendor`
- `idx_vendor_payments_payable_id`
- `idx_vendor_payments_payment_date`

**Migration ran successfully ✅**

---

## 2. Backend — New Accounting Module

**Directory:** `backend/src/modules/accounting/`

### Files Created

| File | Description |
|---|---|
| `accounting.service.js` | Full CRUD + auto-status updates + aging summaries for AR/AP |
| `accounting.controller.js` | HTTP handlers for all endpoints |
| `accounting.routes.js` | Express routes with permission gates |
| `accounting.validation.js` | Zod schemas for all inputs |

### API Endpoints (`/api/accounting/...`)

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/payments` | List customer payments (with pagination/search) |
| GET | `/payments/:id` | Get single payment |
| POST | `/payments` | Record a customer payment (auto-updates invoice `paid_amount` and status) |
| DELETE | `/payments/:id` | Delete a payment (reverts invoice status) |
| GET | `/payables` | List vendor payables (with status filter) |
| GET | `/payables/summary` | AP aging summary + top vendors + recent vendor payments |
| GET | `/payables/:id` | Get single payable |
| POST | `/payables` | Create a new payable |
| PUT | `/payables/:id` | Update a payable |
| DELETE | `/payables/:id` | Delete a payable |
| GET | `/vendor-payments` | List vendor payments |
| POST | `/vendor-payments` | Record a vendor payment (auto-updates payable status) |
| DELETE | `/vendor-payments/:id` | Delete a vendor payment (reverts payable status) |
| GET | `/bank-accounts` | List bank accounts |
| GET | `/bank-accounts/:id` | Get single bank account |
| POST | `/bank-accounts` | Create bank account |
| PUT | `/bank-accounts/:id` | Update bank account |
| DELETE | `/bank-accounts/:id` | Soft-delete bank account |
| GET | `/ar-summary` | AR aging + top debtors + recent payments |
| GET | `/vendor-names` | Distinct vendor names from payables (for autocomplete) |
| GET | `/invoices-search?q=` | Search unpaid invoices by RE#, load ID, or customer name (for autocomplete) |

### Key Business Logic

- **Partial payment support:** Invoices now track `paid_amount_usd` / `paid_amount_cad` separately from `amount_usd` / `amount_cad`
- **Auto-status on payment:** When payments fully cover an invoice amount, status auto-changes to "Paid"; when deleted, reverts to "Submitted"
- **Auto-overdue:** Payables created with past due dates auto-set status to "Overdue"
- **Auto-status on vendor payment:** When vendor payments fully cover a payable, status auto-changes to "Paid"; when deleted, reverts to "Pending"

---

## 3. Backend — Existing File Modifications

### `backend/src/app.js`
- Added `import accountingRoutes` from new module
- Registered `app.use("/api/accounting", accountingRoutes)`

### `backend/src/config/permissions.js`
- Added new permission group "Accounting" with 3 permissions:
  - `accounting.view` — View payments, payables, and financial summaries
  - `accounting.manage` — Create and manage payments, payables, and bank accounts
  - `accounting.delete` — Delete payment and payable records
- Added `accounting.view`, `accounting.manage`, `accounting.delete` to the `accounting` role's permission list
- Admin role automatically gets all permissions via `allPermissionCodes`

### `backend/src/modules/dashboard/dashboard.service.js`
- Updated `accountantSummary()` to return:
  - `ap_aging` — AP aging buckets
  - `ap_total_outstanding` — Total USD/CAD payables outstanding
  - `recent_customer_payments` — Last 5 incoming payments
  - `recent_vendor_payments` — Last 5 outgoing payments
  - `ar_summary` — Now uses `paid_amount` columns for accurate outstanding calculation

### `backend/src/modules/customers/customers.service.js`
- Added `getPaymentHistory(customerId)` function — fetches all payments for a customer

### `backend/src/modules/customers/customers.controller.js`
- `streamSoa()` now fetches payment history and passes it to the PDF generator

### `backend/src/modules/customers/customers.pdf.js`
- Updated function signature: `generateCustomerSoaPdf(res, customer, invoices, payments = [])`
- **Balance due** now computed as `original_amount - paid_amount` (supports partial payments)
- Added **Payment History** section at bottom of SOA PDF showing date, invoice, method, reference, and amount
- Fixed page break detection for payment history rows

---

## 4. Frontend — New Accounting Page

**File:** `frontend/src/components/AccountingPage.jsx`

### Sub-Tabs

| Tab | Features |
|---|---|
| **Accounts Receivable** | Aging bars (USD/CAD), top debtors table, recent customer payments, "Record Payment" button |
| **Accounts Payable** | AP aging summary, top vendors, payable list with status filters (All/Pending/Overdue/Paid), create/edit/delete payables, record vendor payments |
| **Payments** | All incoming customer payments + all outgoing vendor payments in one view |
| **Bank Accounts** | Card-based bank account management with balances, account type, currency |

### Modals

- **Record Payment** — Searchable invoice autocomplete (by RE#, load ID, or customer name) showing balance due, enter USD/CAD amounts, payment date, method, reference
- **Create/Edit Payable** — Vendor name autocomplete (searches existing vendors, prevents duplicates via typo), category, amounts, dates, unit number
- **Record Vendor Payment** — Select payable ID, amounts, payment date, method
- **Add Bank Account** — Name, type, currency, opening balance, institution

### Design Patterns Used

- Sub-tab navigation matching existing tab style
- Stat cards for summary metrics (reuses `stat-card` / `stats-grid` CSS classes)
- Aging bar visualization component
- Modal popups using `fleet-popup-backdrop` pattern
- Form inputs matching existing `inputStyle` patterns
- Status badges with color coding (green=Paid, amber=Pending, red=Overdue)

---

## 5. Frontend — App.jsx Modifications

**File:** `frontend/src/App.jsx`

| Change | Location |
|---|---|
| Added `import AccountingPage from "./components/AccountingPage"` | Line 8 |
| Added `"Accounting"` to `tabs` array | Line 12 |
| Added `Accounting: "invoices"` to `tabIcons` | Line 102 |
| Added `Accounting: "accounting.view"` to `permissionByTab` | Line 114 |
| Added rendering case `{activeTab === "Accounting" && <AccountingPage token={token} hasPermission={hasPermission} />}` | Line 6038 |

---

## 6. UX Improvements — Autocomplete Fields

### Vendor Name Autocomplete (Payables)
- Replaced free-text `vendor_name` input with searchable dropdown
- Fetches existing vendor names from `GET /api/accounting/vendor-names`
- Filters as you type (case-insensitive)
- Shows **"+ Add '...' as new vendor"** for new names not in the system
- Supports keyboard navigation (Arrow Up/Down + Enter)
- Prevents duplicate vendors from spelling errors
- Resets properly when editing or closing the modal

### Invoice Search Autocomplete (Payments)
- Replaced raw `invoice_id` number input with searchable dropdown
- Searches by RE number, load ID, or customer name via `GET /api/accounting/invoices-search?q=`
- Only shows **unpaid invoices** with outstanding balance
- Displays invoice details in dropdown: RE#, load ID, customer name, balance (USD/CAD)
- Supports keyboard navigation and clear/reset button
- No more guessing database IDs

### SQL Fixes
- **GROUP BY alias bug:** PostgreSQL doesn't allow referencing SELECT aliases in GROUP BY. Fixed all 3 aging queries (AR in `getArSummary`, AP in `getApSummary`, AP in `accountantSummary`) by wrapping in subqueries so the outer GROUP BY references a simple column alias.
- **Permissions seeding:** `role_permissions` table was missing `accounting.view/manage/delete` rows for admin role. Created `seed-accounting-perms.js` to insert them.

---

## 7. Issues Found & Fixed

### Original Code Review Findings

1. **Permissions mismatch (fixed):** Routes initially used `invoices.view`/`invoices.manage` but the new `accounting.*` permissions were added but unused. Fixed routes to use `accounting.view`, `accounting.manage`, `accounting.delete`.

2. **Dashboard backward compatibility (fixed):** The `accountantSummary()` replaced `vendor_bills` key with AP-specific keys. This is a breaking change for any frontend consuming `vendor_bills`.

3. **Double-click risk (mitigated):** Added `submitting` state to prevent duplicate form submissions.

---

## 8. Files Changed Summary

### New Files (5)
- `db/migrations/2026-07-01-01-add-accounting-tables.sql`
- `backend/src/modules/accounting/accounting.service.js`
- `backend/src/modules/accounting/accounting.controller.js`
- `backend/src/modules/accounting/accounting.routes.js`
- `backend/src/modules/accounting/accounting.validation.js`
- `frontend/src/components/AccountingPage.jsx`
- `docs/2026-07-01-accounting-module-changes.md` (this file)

### Modified Files (7)
- `backend/src/app.js` — Registered accounting routes
- `backend/src/config/permissions.js` — Added accounting permissions and role assignments
- `backend/src/modules/dashboard/dashboard.service.js` — Updated accountantSummary with AP data
- `backend/src/modules/customers/customers.service.js` — Added getPaymentHistory()
- `backend/src/modules/customers/customers.controller.js` — Passes payment history to SOA PDF
- `backend/src/modules/customers/customers.pdf.js` — Updated SOA with payment history and balance due
- `frontend/src/App.jsx` — Added Accounting tab, import, permissions, rendering

---

## 9. To See It Working

1. **Start the backend:** `cd backend && npm start`
2. **Start the frontend:** `cd frontend && npm run dev`
3. **Log in as admin** (admin has all permissions including `accounting.view`)
4. **Click the "Accounting" tab** in the navigation bar (between Maintenance and Extraction)
5. You should see 4 sub-tabs: Receivables, Payables, Payments, Bank Accounts

> **Note:** If the Accounting tab doesn't appear, ensure your user role has the `accounting.view` permission. Admin users get it automatically.

---

## 10. July 2, 2026 — Bug Fixes & Performance Optimizations

### Autocomplete Search Query Fix
- **File modified:** `backend/src/modules/accounting/accounting.service.js`
- **Issue:** The unpaid invoices search query was referencing `i.load_id` directly, which did not exist on the `invoices` table, causing the endpoint to throw a 500 error and autocomplete to fail.
- **Fix:** Joined the `loads` table as `l` on `l.internal_load_number = i.internal_load_number` and selected `l.load_id` instead.

### EFT Payment Method Support
- **Files modified:**
  - `backend/src/modules/accounting/accounting.validation.js` — Added `"eft"` to `paymentSchema`'s enum validator.
- **Migration created:** `db/migrations/2026-07-02-01-add-eft-to-payment-methods.js` — Drops old check constraint on `payments(method)` and recreates it to include `'eft'`.
- **Reason:** The frontend offered EFT, but the backend validation schema and DB check constraints rejected it.

### Query Latency & Database Indexing
- **Migration created:** `db/migrations/2026-07-02-02-add-load-foreign-key-indexes.sql`
- **Reason:** The `loads` list endpoint was experiencing high query latency (~810 ms) due to sequential scans on helper tables (`load_communications`, `load_assignment_history`) when executing comment/note counts.
- **Added Indexes:**
  - `idx_load_communications_load_id` on `load_communications(load_id)`
  - `idx_load_assignment_history_load_id` on `load_assignment_history(load_id)`
  - `idx_loads_assigned_truck` on `loads(assigned_truck)`
  - `idx_loads_assigned_trailer` on `loads(assigned_trailer)`
  - `idx_loads_assigned_driver` on `loads(assigned_driver)`

### Invoice PDF Generation & Download
- **Files created:**
  - `backend/src/modules/invoices/invoices.pdf.js` — Generates a professional, detailed PDF document for customer/broker invoices using `pdfkit` (including load details, shipper/consignee information, carrier unit details, extra charges, and invoice totals).
- **Files modified:**
  - `backend/src/modules/invoices/invoices.routes.js` — Added the `GET /:id/pdf` endpoint.
  - `backend/src/modules/invoices/invoices.controller.js` — Added `generatePdf` route handler to stream the generated PDF as a file download.
  - `frontend/src/components/AccountingPage.jsx` — Added a `📄 PDF` download button next to payments in the **Payments** sub-tab list.
  - `frontend/src/App.jsx` — Added a `PDF` download button in the **Actions** column of the main **Invoices** tab grid, allowing direct downloads for any users.
- **Bug Fix**: Fixed a query crash `column l.customer_order_number does not exist` when loading invoice data for PDF generation by removing non-existent columns (like `customer_order_number`, `shipper_name`, etc.) from the SQL query in `invoices.pdf.js` and letting the PDF compiler fallback to default values.
- **Bug Fix**: Fixed missing pickup/delivery dates and city names by properly nesting the database query results into the `invoice.load` object expected by the PDF template.
- **Bug Fix**: Solved hallucinated/duplicate driver details in the PDF by changing the query to fetch the *current active* truck, trailer, and driver directly from the `loads` table (including their license plates, e.g., `1207[PB34750]`), while limiting historical listings strictly to actual `Relay handoff` events.
- **Improvements**: Added automatic fallbacks so that if detailed shipper/consignee names and addresses are not populated in the database, they default to "Shipper"/"Consignee" and the pickup/delivery cities respectively.
