# Address Feature Implementation - Handoff Notes

**Date:** July 2, 2026  
**Status:** Partially Complete — Backend done, Frontend forms done, Mapbox integration pending

---

## Goal

Allow users to enter **full street addresses** (e.g., "123 Main St, Brantford, ON N3T 1M1") for pickup and delivery locations. The system should:

1. Use full addresses for **accurate distance calculation** (address-to-address via Mapbox Directions API)
2. Continue showing **only city names** in the loads list and dashboard (not full addresses)
3. Store both the full address and the extracted city separately

---

## What's Done

### 1. Database Migration

**File:** `db/migrations/2026-07-02-04-add-full-address-to-loads.sql`

```sql
ALTER TABLE loads ADD COLUMN IF NOT EXISTS pickup_address TEXT;
ALTER TABLE loads ADD COLUMN IF NOT EXISTS delivery_address TEXT;

-- Migrated existing city data as defaults
UPDATE loads SET pickup_address = pickup_city WHERE pickup_address IS NULL;
UPDATE loads SET delivery_address = delivery_city WHERE delivery_address IS NULL;
```

> ⚠️ **Action needed:** Run this migration on your database.

---

### 2. Backend — Loads Service

**File:** `backend/src/modules/loads/loads.service.js`

- `createLoad()`: Now inserts `pickup_address` and `delivery_address` (falls back to city if null)
- `updateLoad()`: Now updates `pickup_address` and `delivery_address` (falls back to city if null)
- Both functions verified with syntax check — ✅ OK

---

### 3. Backend — Loads Validation

**File:** `backend/src/modules/loads/loads.validation.js`

Added to `loadSchema`:

```javascript
pickup_address: z.preprocess(emptyToNull, z.string().nullable().optional()),
delivery_address: z.preprocess(emptyToNull, z.string().nullable().optional()),
```

Both fields are optional — the form will work even if users don't enter addresses.

---

### 4. Frontend — App.jsx

**State & Data Flow:**
- `newLoad` state: Added `pickup_address` and `delivery_address` fields
- `makeLoadDraft()`: Copies address fields from load data
- `buildLoadPayload()`: Sends addresses to API (falls back to city if empty)
- `resetNewLoad()`: Clears address fields on form reset
- `startEditLoad()`: Populates address fields when editing

**Form UI:**
- New load modal: Added "Pickup Address" and "Delivery Address" input fields
- Drawer (edit) form: Added address input fields

**Distance Calculation:**
- `handleCalculateNewLoadMiles()`: Uses `pickup_address || pickup_city` for distance
- `handleCalculateDrawerMiles()`: Uses `pickup_address || pickup_city` for distance
- Still calls `calculateOSRMiles()` (needs Mapbox update — see below)

---

## What's NOT Done

### 1. Mapbox Directions API Integration ⬜

**Current state:** Distance calculation still uses OSRM (Nominatim geocoding + OSRM routing).

**What needs to happen:**

1. Get a Mapbox API token (free tier: 100,000 requests/month)
2. Replace `getCoordinates()` and `calculateOSRMiles()` in `frontend/src/App.jsx` with Mapbox Directions API calls
3. Store the Mapbox token in environment variables

**Mapbox Directions API endpoint:**
```
https://api.mapbox.com/directions/v5/mapbox/driving/{longitude1},{latitude1};{longitude2},{latitude2}?access_token={YOUR_MAPBOX_TOKEN}
```

**Reference:** [Mapbox Directions API Docs](https://docs.mapbox.com/api/navigation/directions/)

---

### 2. Dashboard & Loads List — City-Only Display ⬜

**Current state:** Dashboard queries already use `pickup_city` and `delivery_city` columns, so cities should display correctly. However, need to verify:

- Loads list table shows only cities (not addresses)
- Dashboard map/pins show only cities
- Search still works on city names
- No address strings leak into display areas

**Verification needed:** Check these locations in `App.jsx`:
- `LoadsByStage` component headers
- Dashboard load cards
- Any place that formats pickup/delivery display text

---

### 3. Database Migration Not Run ⬜

Run this before testing:

```bash
cd backend
node -e "
const { query } = require('./src/db/pool.js');
const fs = require('fs');
const sql = fs.readFileSync('../db/migrations/2026-07-02-04-add-full-address-to-loads.sql', 'utf8');
query(sql).then(() => console.log('Migration applied successfully')).catch(err => console.error('Migration error:', err));
"
```

---

### 4. Extraction Service ⬜

The document extraction service (`backend/src/modules/extraction/extraction.service.js`) currently extracts `pickup_city` and `delivery_city` from load documents. It may need to be updated to also extract full addresses if that data is available in the documents.

---

### 5. Invoice PDF ⬜

The invoice PDF (`backend/src/modules/invoices/invoices.pdf.js`) currently shows city names for shipper/consignee. You may want to show full addresses on invoices — depends on your preference.

---

## Key Design Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Store addresses | Separate columns (`pickup_address`, `delivery_address`) | Cities remain in their own columns for display |
| Address fields | Optional in schema | Backward compatible — existing loads keep working |
| Fallback | Address falls back to city | If no address entered, city is used as address |
| Display | Dashboard/list show cities only | User requirement — full addresses only in details |
| Distance API | Mapbox Directions (planned) | User chose Mapbox over OSRM for accuracy |

---

## Environment Variables Needed

Add to your `.env` file:

```
MAPBOX_ACCESS_TOKEN=pk.your_mapbox_token_here
```

---

## Testing Checklist

- [ ] Run database migration
- [ ] Create a new load with full addresses — verify both city and address are saved
- [ ] Create a new load with only cities (no addresses) — verify it still works
- [ ] Edit a load and add addresses — verify they save correctly
- [ ] Calculate distance — verify it uses the full address for more accurate routing
- [ ] Check loads list — verify only cities show (not addresses)
- [ ] Check dashboard — verify only cities show
- [ ] Generate invoice PDF — verify city/address display is correct

---

## Files Modified

| File | Changes |
|------|---------|
| `db/migrations/2026-07-02-04-add-full-address-to-loads.sql` | **NEW** — Adds address columns |
| `backend/src/modules/loads/loads.service.js` | Added address handling in createLoad/updateLoad |
| `backend/src/modules/loads/loads.validation.js` | Added address fields to schema |
| `frontend/src/App.jsx` | Added address state, form fields, and data flow |

---

## Next Steps (Priority Order)

1. **Run the database migration**
2. **Implement Mapbox Directions API** — Replace OSRM with Mapbox for accurate address-to-address routing
3. **Verify dashboard/list city-only display** — Make sure addresses don't leak into display areas
4. **Test the full flow end-to-end**
5. **Optionally:** Update extraction service to pull full addresses from documents
6. **Optionally:** Show full addresses on invoice PDFs
