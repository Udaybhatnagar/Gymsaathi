# GymSaathi — Gym management SaaS

A complete website for gym owners: members, plans, fees, receipts, attendance (desk + QR), enquiries,
staff, reports and WhatsApp reminders with a UPI payment link. Multi-tenant: one installation serves many gyms.

**Stack:** React 19 + Vite + Tailwind CSS 4 · Node.js + Express 5 · PostgreSQL

---

## 1. What's inside

| Area | What it does |
|---|---|
| **Landing page** (`/`) | Marketing site: features, pricing, FAQ, sign-up |
| **Log in** | Gym owners use credentials issued by the platform admin |
| **Platform admin** (`/admin`) | Provision gyms, issue temporary owner passwords, manage subscription invoices, open WhatsApp reminders, and suspend, restore or archive gym access |
| **Website traffic** (inside platform admin) | Count public website visitors, visits and page views by date, with a breakdown by page category |
| **Overview** (`/app`) | Money to collect this week, today's collection, renewal rate, open enquiries, member table with quick actions, live check-ins, dropout alerts, monthly collection chart |
| **Members** | Search, filters (active / expiring / expired / fee pending / no plan), bulk WhatsApp, add/edit, profile with plans, payments, visit grid, message history |
| **Payments** | Date ranges, method filter, totals, receipt numbers, printable receipts, WhatsApp receipts |
| **Attendance** | Front-desk check-in, QR poster, daily list, 7-day chart, busiest hour |
| **Leads** | Enquiries with follow-up dates, "call today" list, one-tap WhatsApp/call, convert to member |
| **Staff** | Owner, front desk and trainer logins with permissions |
| **Reports** | Monthly collection, 6-month trend, payment methods, plans sold, members who did not renew, enquiry sources |
| **Settings** | Gym profile, UPI ID, GSTIN, plans, editable WhatsApp message texts, WhatsApp API connection |
| **Public pages** | `/pay/:gym` — UPI payment page · `/checkin/:gym` — QR check-in kiosk |

### WhatsApp — two modes
1. **Free one-tap (default):** the app prepares each message; tapping the button opens WhatsApp with the text
   already typed. You press send. No cost.
2. **Automatic (WhatsApp Cloud API):** messages are sent by the server through Meta. Needs a WhatsApp Business
   API number, approved templates, and Meta charges per message. Set it up in **Settings → WhatsApp**.

Every reminder carries a link to `/pay/<your-gym>?amount=...` which opens any UPI app with the amount filled in.

---

## 2. Run it on your computer

**You need:** Node.js 20.19 or newer, and PostgreSQL 14 or newer (local install, or a free cloud database such as
Neon or Supabase).

```bash
# 1. Install packages for server and client
npm run install:all

# 2. Create the database (skip if you use a cloud database — just copy its URL)
createdb gymsaathi

# 3. Configure the server
cp server/.env.example server/.env
#    then edit server/.env → DATABASE_URL and JWT_SECRET

# 4. Create tables + load the demo gym
npm run db:setup

# 5. Start (two terminals)
npm run dev:server     # API on http://localhost:5000
npm run dev:client     # Website on http://localhost:5173
```

Open http://localhost:5173 and click **Try the demo**, then **Log in** with the prefilled
`demo@gymsaathi.in` account. The read-only demo has 90 sample members, payments, attendance and enquiries.

Other demo logins (same password): `desk@gymsaathi.in` (front desk), `ravi@gymsaathi.in` (trainer).

Run `npm run seed --prefix server` to ensure the demo is available. To refresh the sample dates,
run `npm run seed --prefix server -- --reset`. This recreates the dedicated demo gym.

To scan a poster with another device, open **Attendance → QR poster** from the public website or
set `APP_URL` to its public address. For local phone testing, run
`npm run dev --prefix client -- --host 0.0.0.0` and open Vite’s **Network** address on both devices.
Both devices must be on the same network.

---

## 3. Put it online

The Express server can serve the built website, so you only need **one web service + one Postgres database**
(e.g. Render, Railway, a VPS, or Hostinger VPS).

```bash
npm run install:all
npm run build                      # builds client/dist
npm run migrate --prefix server    # once, and after every schema change
npm run seed --prefix server       # load the read-only demo gym
npm start                          # serves API + website on PORT
```

Environment variables on the server:

| Variable | Example |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | `postgres://user:pass@host:5432/gymsaathi` |
| `DB_SSL` | `true` for most cloud databases |
| `JWT_SECRET` | a long random string (required in production) |
| `APP_URL` | `https://yourdomain.in` — used in payment links inside WhatsApp messages |
| `WA_GRAPH_VERSION` | `v24.0` (only for automatic WhatsApp) |

### Enable the platform admin

Apply the database migration before starting this version, then generate the platform password from the repository root.

```bash
npm run migrate --prefix server
npm run admin:credential --prefix server
```

Set `PLATFORM_ADMIN_EMAIL` to your email and copy the printed `PLATFORM_ADMIN_PASSWORD_HASH` to `server/.env` for local development or to the deployment environment. In a hosting dashboard, paste only the hash value without the enclosing quotes. Save the generated password privately, restart the API, and sign in at `/admin`.

- Use **Add gym** to choose a subscription plan, the first billing dates and an optional QR link name. GymSaathi generates a unique link when the name is blank. Configure `APP_URL` to the public site address before sharing check-in links.
- Copy the owner’s temporary credentials from the confirmation dialog. The owner sets a private password on first sign-in. **Reset owner password** issues another temporary password and ends the owner’s previous sessions.
- Use **New billing period** and **Record payment** to track monthly subscription fees. **WhatsApp reminder** opens a draft for any gym with a balance due.
- Use **Suspend login** to end owner and staff sessions and pause check-in. Archived gyms remain available through the **Archived** filter, with their records and billing history. Restoring an archived gym brings it back in a suspended state.

---

## 4. Project structure

```
gymsaathi/
├── server/
│   ├── sql/schema.sql          # all tables + member_summary view
│   └── src/
│       ├── index.js            # Express app, routes, serves client/dist in production
│       ├── config.js, db.js
│       ├── migrate.js, seed.js
│       ├── middleware/auth.js  # JWT login + role checks
│       ├── lib/                # dates (IST), validation, members, messages, whatsapp, gyms, errors
│       └── routes/             # auth, dashboard, members, plans, payments, attendance,
│                               # enquiries, staff, reports, settings, whatsapp, public
└── client/
    ├── index.html, vite.config.js
    └── src/
        ├── App.jsx, main.jsx, index.css (Tailwind theme)
        ├── lib/                # api client, auth, formatting, data hooks, WhatsApp sender
        ├── components/         # UI kit, layout, member/payment modals, WhatsApp queue, QR
        └── pages/              # Landing, Auth, Overview, Members, MemberProfile, Payments, Receipt,
                                # Attendance, Leads, Staff, Reports, Settings, PublicPay, PublicCheckin
```

### Key design decisions
- **Money is stored in whole rupees** (integers) — no rounding errors.
- **Dates are business dates in IST** (`YYYY-MM-DD`), so "today" is always Indian time whatever the server's time zone.
- **Member status is computed, not stored:** `member_summary` (a SQL view) gives each member's latest plan,
  pending amount (plans billed − payments) and last visit. Active / expiring (≤ 7 days) / expired is worked out per request.
- **Plans are snapshotted** onto each membership, so changing a plan's price never rewrites history.
- **Every query is scoped by `gym_id`** from the login token — one gym can never see another gym's data.
- **Roles:** owner (everything), staff/trainer (daily work). Only owners delete records, edit plans, settings and staff.

---

## 5. API summary

All routes are under `/api`. Logged-in routes need `Authorization: Bearer <token>`.

| Route | Purpose |
|---|---|
| `POST /auth/login`, `GET /auth/me`, `POST /auth/change-password` | Gym owner and staff accounts |
| `/admin/*` | Separate platform authentication and gym, billing and access management |
| `GET /dashboard` | Everything on the Overview page |
| `GET/POST /members`, `GET/PUT/DELETE /members/:id` | Members (list supports `status`, `search`, `sort`, `page`) |
| `POST /members/:id/memberships` | Renew / add a plan (with optional payment) |
| `GET/POST/PUT/DELETE /plans` | Membership plans |
| `GET/POST /payments`, `GET/DELETE /payments/:id` | Payments and receipts |
| `GET/POST /attendance`, `DELETE /attendance/:id` | Check-ins |
| `GET/POST /enquiries`, `PUT/DELETE /enquiries/:id`, `PATCH /enquiries/:id/status`, `POST /enquiries/:id/convert` | Leads |
| `GET/POST /staff`, `PUT /staff/:id` | Staff |
| `GET /reports?month=YYYY-MM` | Monthly report |
| `GET /settings`, `PUT /settings/gym`, `PUT /settings/templates`, `PUT /settings/whatsapp`, `POST /settings/whatsapp/test` | Settings |
| `POST /whatsapp/prepare`, `POST /whatsapp/log`, `POST /whatsapp/send`, `GET /whatsapp/log` | WhatsApp |
| `GET /public/gyms/:slug`, `POST /public/gyms/:slug/checkin` | Public pay + check-in pages |

---

## 6. Ideas for the next version
- Razorpay UPI AutoPay for automatic monthly renewals
- Daily 9 AM automatic reminders (cron job) in API mode
- Hindi interface toggle
- Member mobile app (React Native) using this same API
- Subscription billing for gyms using GymSaathi (your own SaaS revenue)
- Biometric/face attendance device integration
