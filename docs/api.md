# CarrierLoop TMS API

Base URL: `http://localhost:4000/api`

Auth header for protected endpoints:

```
Authorization: Bearer <JWT_TOKEN>
```

All protected endpoints require a valid JWT token. Endpoint-level permissions are enforced via the RBAC system.

---

## Authentication

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `POST` | `/auth/login` | Public | Login and receive JWT token |
| `GET` | `/auth/me` | Authenticated | Get current user profile and permissions |

### POST /auth/login

```json
// Request
{ "email": "admin@example.com", "password": "password" }

// Response
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "uuid",
    "name": "Admin",
    "email": "admin@example.com",
    "role": "admin",
    "is_active": true,
    "permissions": ["dashboard.view", "loads.view", ...]
  }
}
```

---

## Fleet Management

### Trucks

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/fleet/trucks` | `fleet.view` | List all trucks with effective status |
| `GET` | `/fleet/trucks/:id` | `fleet.view` | Get single truck |
| `POST` | `/fleet/trucks` | `fleet.manage` | Create truck |
| `PUT` | `/fleet/trucks/:id` | `fleet.manage` | Update truck |
| `DELETE` | `/fleet/trucks/:id` | `fleet.delete` | Delete truck |

**Truck fields:** `unit_number` (required, unique), `vin` (optional, unique), `plate` (optional), `truck_type` (`cross_border` | `local_delivery` | `spare`), `status` (`available` | `assigned` | `maintenance` | `in_transit` | `idle`)

### Trailers

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/fleet/trailers` | `fleet.view` | List all trailers with tracking status and last known location |
| `GET` | `/fleet/trailers/:id` | `fleet.view` | Get single trailer |
| `POST` | `/fleet/trailers` | `fleet.manage` | Create trailer |
| `PUT` | `/fleet/trailers/:id` | `fleet.manage` | Update trailer |
| `DELETE` | `/fleet/trailers/:id` | `fleet.delete` | Delete trailer |

**Trailer fields:** `trailer_number` (required, unique), `vin` (optional, unique), `plate` (optional), `status`, `trailer_year` (optional)

### Drivers

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/fleet/drivers` | `fleet.view` | List all drivers with effective status |
| `GET` | `/fleet/drivers/:id` | `fleet.view` | Get single driver |
| `POST` | `/fleet/drivers` | `fleet.manage` | Create driver |
| `PUT` | `/fleet/drivers/:id` | `fleet.manage` | Update driver |
| `DELETE` | `/fleet/drivers/:id` | `fleet.delete` | Delete driver |

**Driver fields:** `full_name` (required, unique), `phone` (required, unique), `status` (`available` | `assigned` | `off_duty`), `default_truck_id` (optional), `pay_type` (`per_mile` | `percentage` | `flat`), `pay_value` (numeric)

---

## Loads

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/loads` | `loads.view` | List loads with pagination, search, sort, and stage filters |
| `GET` | `/loads/:id` | `loads.view` | Get single load with truck/trailer/driver details |
| `POST` | `/loads` | `loads.manage` | Create a load manually |
| `PUT` | `/loads/:id` | `loads.manage` | Update a load |
| `POST` | `/loads/auto-create` | `loads.manage` | Auto-create load from structured JSON (wraps load in `{ "load": { ... } }`) |
| `PATCH` | `/loads/:id/assign` | `loads.manage` | Update truck/trailer/driver assignment |
| `PATCH` | `/loads/:id/relay-handoff` | `loads.manage` | Relay handoff (swap driver/truck at a location) |
| `PATCH` | `/loads/:id/stage` | `loads.manage` | Update load stage |
| `PATCH` | `/loads/:id/switch-trailer` | `loads.manage` | Switch trailer mid-load with reason |
| `GET` | `/loads/:id/history` | `loads.view` | Get assignment and stage change history |
| `GET` | `/loads/driver/:driverId/trailer-suggestions` | `loads.view` | Get top 3 trailer suggestions for a driver based on usage history |
| `DELETE` | `/loads/:id` | `loads.delete` | Delete a load |

### Query Parameters for GET /loads

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | number or `"all"` | `"50"` | Page size |
| `page` | number | `1` | Page number |
| `search` | string | `""` | Search across load_id, internal_load_number, broker, cities, driver, truck, trailer |
| `sort` | string | `"created_desc"` | Sort: `created_asc`, `created_desc`, `pickup_asc`, `pickup_desc`, `delivery_asc`, `delivery_desc`, `stage_asc`, `stage_desc` |
| `stages` | string (repeatable) | `[]` | Filter by stage(s), e.g. `?stages=Booked&stages=Delivered` |

### Load Stages

`Booked` → `Going to pickup` → `at pickup` → `Manifest pending` → `Entry pending` → `in yard` → `Going to delivery` → `At Delivery` → `Delivered` → `invoiced` (or `Cancelled`)

### Load Fields

`load_id` (required, min 3 chars), `internal_load_number`, `broker_name` (required), `pickup_city` (required), `pickup_datetime` (required, ISO 8601), `pickup_window_end`, `delivery_city` (required), `delivery_datetime` (required, ISO 8601), `delivery_window_end`, `rate` (required, non-negative), `currency` (`USD` | `CAD`, default `USD`), `miles` (required, non-negative), `pars_paps`, `customs_broker`, `assigned_truck` (int, nullable), `assigned_trailer` (int, nullable), `assigned_driver` (int, nullable), `stage` (default `Booked`), `border_eta`, `customs_cleared_at`, `invoice_submission_target` (`broker` | `factoring`), `invoice_submitted_at`, `is_reefer`, `is_hazmat`, `is_team`, `is_high_priority`, `is_border_crossing`, `customer_id` (int, nullable)

---

## Invoices

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/invoices` | `invoices.view` | List invoices (unified view: loads with internal_load_number + imported invoices) |
| `GET` | `/invoices/meta` | `invoices.view` | Get next internal load number |
| `GET` | `/invoices/ar-summary` | `invoices.view` | AR summary: status breakdown, aging buckets, top debtors, total outstanding |
| `GET` | `/invoices/:id` | `invoices.view` | Get single invoice |
| `POST` | `/invoices` | `invoices.manage` | Create invoice (upserts on internal_load_number conflict) |
| `PUT` | `/invoices/:id` | `invoices.manage` | Update invoice |
| `DELETE` | `/invoices/:id` | `invoices.delete` | Delete invoice |

### Query Parameters for GET /invoices

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `limit` | number or `"all"` | `"50"` | Page size |
| `page` | number | `1` | Page number |
| `search` | string | `""` | Search across internal_load_number, broker, customer, submitted_to, source |

### Invoice Fields

`internal_load_number`, `broker_name`, `amount_usd` (numeric, nullable), `amount_cad` (numeric, nullable), `submitted_to_name`, `submission_target` (`broker` | `factoring`), `status` (`Draft` | `Submitted` | `Acknowledged` | `Paid` | `Overdue`, default `Draft`), `submitted_at`, `due_date` (auto-calculated from customer payment terms if not provided), `customer_id` (int, nullable)

---

## Customers

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/customers` | `invoices.view` | List all customers with YTD revenue and outstanding balance |
| `GET` | `/customers/:id` | `invoices.view` | Get single customer with revenue/outstanding |
| `GET` | `/customers/:id/soa` | `invoices.view` | Stream Statement of Account PDF |
| `POST` | `/customers` | `invoices.manage` | Create customer |
| `PUT` | `/customers/:id` | `invoices.manage` | Update customer |
| `DELETE` | `/customers/:id` | `invoices.delete` | Delete customer |

### Customer Fields

`name` (required, unique), `contact_info`, `payment_terms` (int, default 30 days), `credit_limit` (numeric, default 0), `insurance_requirements`, `claims_history`

---

## Expenses

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/expenses` | `maintenance.view` | List all expenses (sorted by date desc) |
| `GET` | `/expenses/:id` | `maintenance.view` | Get single expense |
| `POST` | `/expenses` | `maintenance.manage` | Create expense (category `Maintenance` routes to maintenance_records table) |
| `PUT` | `/expenses/:id` | `maintenance.manage` | Update expense |
| `DELETE` | `/expenses/:id` | `maintenance.delete` | Delete expense |

### Expense Fields

`category` (required: `Fuel` | `Maintenance` | `Tolls` | `Scale Tickets` | `Parking` | `Truck Wash` | `Office Expenses` | `Insurance`), `amount` (required, numeric), `date` (required, YYYY-MM-DD), `unit_number` (required), `description`

---

## Maintenance

### Records

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/maintenance` | `maintenance.view` | List all maintenance records |
| `GET` | `/maintenance/:id` | `maintenance.view` | Get single record |
| `POST` | `/maintenance` | `maintenance.manage` | Create maintenance record |
| `PUT` | `/maintenance/:id` | `maintenance.manage` | Update maintenance record |
| `DELETE` | `/maintenance/:id` | `maintenance.delete` | Delete maintenance record |

**Record fields:** `service_date` (required, YYYY-MM-DD), `unit_number` (required), `total_amount` (required, numeric), `description` (required), `odometer` (optional, int)

### Reminders

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/maintenance/reminders` | `maintenance.view` | List incomplete reminders (sorted by due_date asc) |
| `POST` | `/maintenance/reminders` | `maintenance.manage` | Create reminder |
| `PATCH` | `/maintenance/reminders/:id/complete` | `maintenance.manage` | Mark reminder as completed |
| `DELETE` | `/maintenance/reminders/:id` | `maintenance.delete` | Delete reminder |

**Reminder fields:** `unit_number` (required), `service_type` (required), `due_date` (optional), `due_odometer` (optional), `notes` (optional)

---

## Tracking

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/tracking/check-ins` | `loads.view` | List check-ins (optional: `?load_id=1`) |
| `POST` | `/tracking/check-ins` | `tracking.manage` | Add a driver check-in |
| `GET` | `/tracking/follow-up` | `risk.view` | Flag loads with no check-in for 4+ hours |

**Check-in fields:** `load_id` (required), `driver_id` (required), `location` (required), `notes` (required)

---

## Profitability

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `POST` | `/profitability/load/:loadId/calculate` | `profitability.manage` | Calculate profitability for a load |
| `GET` | `/profitability/load/:loadId` | `profitability.view` | Get profitability data for a load |
| `PATCH` | `/profitability/driver/:driverId/pay-config` | `profitability.manage` | Update driver pay configuration |
| `GET` | `/profitability/truck-monthly` | `profitability.view` | Get profit per truck per month |

### Calculate Request Body

```json
{
  "detention": 0,
  "layover": 0,
  "fuel_cost_per_mile": 0.72,
  "driver_pay_override": null
}
```

### Driver Pay Config Body

```json
{ "mode": "per_mile", "value": 0.65 }
```

`mode`: `per_mile` | `percentage` | `flat`

---

## Dashboard

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/dashboard/summary` | `dashboard.view` | Standard dashboard summary |
| `GET` | `/dashboard/daily-schedule` | `dashboard.view` | Daily schedule with pickups/deliveries for a date |
| `GET` | `/dashboard/owner` | `dashboard.view` | Owner view: revenue, outstanding, fleet stats, top customers |
| `GET` | `/dashboard/accountant` | `dashboard.view` | Accountant view: pending invoices, overdue, vendor bills, AR |
| `GET` | `/dashboard/egress-stats` | `dashboard.view` | API bandwidth usage statistics |
| `POST` | `/dashboard/egress-stats/clear` | `users.manage` | Clear egress tracking statistics |

### Query Parameters for GET /dashboard/summary

| Param | Type | Default | Description |
|-------|------|---------|-------------|
| `window` | string | `"today"` | Time window: `today`, `tomorrow`, `7d`, `all`, `custom` |
| `date` | string | — | Required when `window=custom`, format `YYYY-MM-DD` |

### Query Parameters for GET /dashboard/daily-schedule

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `date` | string | Yes | Target date, format `YYYY-MM-DD` |

---

## Communication Log

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `POST` | `/communications` | `communications.manage` | Add communication log entry |
| `GET` | `/communications/:loadId` | `communications.view` | List logs for a load |
| `PUT` | `/communications/:id` | `communications.manage` | Update a log entry |
| `DELETE` | `/communications/:id` | `communications.manage` | Delete a log entry |

### Communication Fields

`load_id` (required), `note_type` (`note` | `communication`, required), `message` (required)

---

## Extraction (Email Parsing)

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `POST` | `/extraction/parse-email` | `extraction.use` | Parse rate confirmation email into structured load data |

### Request Body

```json
{
  "email_text": "Pickup: Detroit, MI\nDelivery: Toronto, ON\nRate: $4200\nMiles: 260\nBroker: NorthLine Brokers"
}
```

### Response

```json
{
  "load_id": null,
  "pickup_city": "Detroit, MI",
  "pickup_datetime": "2026-03-15T09:00:00.000Z",
  "pickup_window_end": null,
  "delivery_city": "Toronto, ON",
  "delivery_datetime": "2026-03-15T18:00:00.000Z",
  "delivery_window_end": null,
  "rate": 4200,
  "currency": "USD",
  "miles": 260,
  "broker_name": "NorthLine Brokers"
}
```

**Supported broker formats:** C.H. Robinson, First Star Logistics, Oakroad Logistics, McLeod, Journey, numbered stop blocks, and generic email patterns.

---

## Load Documents

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `GET` | `/load-documents` | `extraction.use` | List available load documents |
| `GET` | `/load-documents/content` | `extraction.use` | Read document text content |
| `GET` | `/load-documents/file` | `extraction.use` | Read raw document file |

---

## Reports

| Method | Endpoint | Permission | Description |
|--------|----------|------------|-------------|
| `POST` | `/reports/loads/view` | `reports.view` | Preview loads report (JSON) |
| `POST` | `/reports/loads/pdf` | `reports.export` | Generate loads report as PDF |
| `GET` | `/reports/truck-profitability` | `reports.view` | Get truck profitability by month |

### Query Parameters for GET /reports/truck-profitability

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `month` | string | No | Month in `YYYY-MM` format (defaults to current month) |

---

## Users & Roles (Admin Only)

All endpoints require `users.manage` permission.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/users` | List all users |
| `GET` | `/users/meta` | Get roles and permission catalog |
| `POST` | `/users` | Create a new user |
| `PUT` | `/users/:id` | Update user details |
| `PUT` | `/users/:id/password` | Reset user password |
| `PUT` | `/users/roles/:roleCode/permissions` | Update permissions for a role |

### Default Roles

| Role | Description |
|------|-------------|
| `admin` | Full system access |
| `dispatcher` | Dispatch operations, load/fleet/maintenance/invoice management, reports, extraction |
| `accounting` | Invoice and report focused access |
| `safety` | Fleet, maintenance, and monitoring access |
| `viewer` | Read-only operational visibility |

---

## Error Responses

All errors return:

```json
{
  "message": "Human-readable error description"
}
```

Common status codes:
- `400` — Validation error or duplicate entry
- `401` — Unauthorized (missing or expired token)
- `403` — Forbidden (insufficient permissions)
- `404` — Resource not found
- `500` — Internal server error

In development mode (`NODE_ENV !== "production"`), error responses also include a `stack` field.
