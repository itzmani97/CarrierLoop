# CarrierLoop TMS

Open-source web application for managing cross-border trucking and freight dispatch operations.

## Quick Start

### Prerequisites
- Node.js 18+
- PostgreSQL 14+

### 1. Configure Environment
```bash
cp backend/.env.example backend/.env
```
Update `DATABASE_URL` and `JWT_SECRET` in `backend/.env` (optional keys enable geocoding via LocationIQ/OpenCage, AI rate-con parsing via Gemini, SMTP email alerts, and ELD integration).

### 2. Install Dependencies
```bash
cd backend && npm install
cd ../frontend && npm install
```

### 3. Initialize Database & Start
```bash
cd backend
npm run migrate
npm run seed
npm run dev
```
In a second terminal:
```bash
cd frontend
npm run dev
```

## Tech Stack

- **Backend:** Node.js + Express
- **Frontend:** React 18 + Vite
- **Database:** PostgreSQL 14+
- **Auth:** JWT with role-based access control (RBAC)
- **Realtime:** Socket.IO (live data updates across clients)
- **OCR/PDF:** Tesseract.js, pdfjs-dist, pdfkit (email extraction, report generation)

## Project Structure

```
carrierloop/
  backend/
    src/
      config/         # Environment, permissions catalog
      db/             # PostgreSQL connection pool
      middleware/      # Auth, validation, error handling, egress tracking
      modules/        # Feature modules (auth, loads, fleet, etc.)
      scripts/        # Seed, migrate, import utilities
  db/
    schema.sql        # Full database schema
    seed.sql          # Initial seed data
    migrations/       # Incremental schema changes
  docs/
    api.md            # API endpoint documentation
  frontend/
    src/
      components/     # Reusable UI components (StatCard, TableCard, LoadsByStage, ParticleSwarm)
      api.js          # API request helper
      socket.js       # Socket.IO client
      App.jsx         # Main application (all tabs and views)
      styles.css      # Global styles
  scripts/            # Backup and deployment scripts (PowerShell)
```

## Features

### Authentication & Authorization
- JWT-based login with configurable token expiry
- 5 built-in roles: `admin`, `dispatcher`, `accounting`, `safety`, `viewer`
- 25+ granular permissions across 10 groups (dashboard, loads, fleet, maintenance, invoices, reports, monitoring, communication, documents, admin)
- Custom role permission management (admin only)

### Dashboard
- **Standard View:** KPI cards (loads by stage, on-time %, idle trucks, loads at risk, monthly revenue/profit), pickups & deliveries today, active transit loads, cross-border balance
- **Schedule View:** Daily work schedule with time-grouped pickup/delivery cards, filtering by country/time range, CSV export, copy-to-clipboard
- **Owner View:** Revenue, outstanding invoices, cash expected, fleet stats, top customers, revenue per truck
- **Accountant View:** Pending invoices, overdue invoices, vendor bills, AR summary
- **Egress View:** API bandwidth tracking statistics

### Risk Monitoring
- Delivery risk: loads with appointment in <6 hours and not completed (shown in dashboard `loads_at_risk`)
- Customs risk: not cleared and border ETA in <4 hours
- 4-hour no-check-in follow-up flagging (via `/tracking/follow-up`)

### Load Lifecycle
- Create loads manually or via email extraction (auto-create)
- Full stage lifecycle: Booked → Going to pickup → at pickup → Manifest pending → Entry pending → in yard → Going to delivery → At Delivery → Delivered → invoiced (or Cancelled)
- Assignment updates with full history tracking
- Mid-load trailer switches with audit trail
- Relay handoff (driver/truck swap at a location)
- Driver trailer suggestions based on usage history
- Auto-calculate miles via OSRM routing API
- Load flags: reefer, hazmat, team, high priority, border crossing

### Fleet Management
- CRUD for trucks, trailers, and drivers
- Duplicate prevention (unit numbers, VINs, driver names, phone numbers)
- Effective status calculation based on active load assignments
- Trailer tracking: last known location, active/idle status
- Driver default truck auto-assignment

### Invoices & Customers
- Invoice lifecycle: Draft → Submitted → Acknowledged → Paid → Overdue
- Auto-due-date calculation based on customer payment terms
- AR (Accounts Receivable) summary with aging buckets (0-30, 31-60, 61-90, 90+ days)
- Customer CRUD with YTD revenue and outstanding balance tracking
- Statement of Account (SOA) generation per customer
- Invoice sync between loads and invoice records

### Expenses
- Track expenses by category: Fuel, Maintenance, Tolls, Scale Tickets, Parking, Truck Wash, Office Expenses, Insurance
- Maintenance category expenses auto-route to maintenance_records table

### Maintenance
- **Reminders Tab:** Service reminders with due date/odometer, complete & complete-and-log workflow
- **Records Tab:** Maintenance history per unit with service date, amount, description, odometer
- **Expenses Tab:** Expense tracking (shared with Expenses module)

### Email Extraction
- Parse raw rate confirmation emails into structured load data
- Supports multiple broker formats: C.H. Robinson, First Star Logistics, Oakroad Logistics, McLeod, Journey, numbered stop blocks
- Extract: pickup/delivery cities, dates/times, rate, currency, miles, broker name

### Reports
- Loads report (preview and PDF export) with filtering by date, stage, currency, broker, city, driver, truck, trailer
- Truck profitability report by month

### Tracking
- Driver check-ins with timestamp, location, and notes
- 4-hour no-check-in follow-up flagging

### Communication
- Per-load communication log (notes and communications)
- CRUD with user attribution

### Users & Roles
- User management (create, update, deactivate)
- Password reset
- Custom role permission assignment
- WhatsApp number tracking per user

### Realtime Updates
- Socket.IO broadcasts `DATA_UPDATED` events on any data mutation
- All clients receive instant UI refresh triggers

## Prerequisites

- Node.js 20+
- PostgreSQL 14+

## Setup

1. Create PostgreSQL database:

```sql
CREATE DATABASE carrierloop;
```

2. Backend setup:

```bash
cd backend
cp .env.example .env
```

3. Update `.env`:

```env
PORT=4000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/carrierloop
JWT_SECRET=your-strong-secret
JWT_EXPIRES_IN=7d
TIMEZONE=America/Toronto
```

4. Install dependencies and seed DB:

```bash
cd backend
npm install
npm run seed
```

5. Start backend:

```bash
npm run dev
```

6. Frontend setup and run:

```bash
cd frontend
npm install
npm run dev
```

Frontend URL: `http://localhost:5173`
Backend URL: `http://localhost:4000`

## Seed Login Credentials

- **Admin**
  - Email: `admin@example.com`
  - Password: `password`
- **Dispatcher**
  - Email: `dispatcher@example.com`
  - Password: `password`

## License

Released under the [MIT License](LICENSE).

## Deployment

The app is configured for [Render](https://render.com) deployment via `render.yaml`:

- **Backend:** Node.js web service (free tier), runs migrations on deploy
- **Frontend:** Static site, built with Vite, proxied to backend via `VITE_API_BASE`

## API Documentation

See [docs/api.md](docs/api.md).
