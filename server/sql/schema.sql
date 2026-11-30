-- GymSaathi database schema (PostgreSQL 14+)
-- Every business table carries gym_id so one database serves many gyms (multi-tenant SaaS).
-- Money is stored as whole rupees (INTEGER). Business dates are stored as DATE in IST.

CREATE TABLE IF NOT EXISTS gyms (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  slug          TEXT NOT NULL UNIQUE,
  phone         TEXT,
  email         TEXT,
  address       TEXT,
  city          TEXT,
  upi_id        TEXT,
  gstin         TEXT,
  receipt_seq   INTEGER NOT NULL DEFAULT 0,
  -- WhatsApp: 'link' = free click-to-WhatsApp, 'api' = automatic via Meta Cloud API
  whatsapp_mode TEXT NOT NULL DEFAULT 'link' CHECK (whatsapp_mode IN ('link', 'api')),
  wa_phone_number_id TEXT,
  wa_access_token    TEXT,
  wa_templates  JSONB NOT NULL DEFAULT '{}'::jsonb,   -- Meta template names per message kind (api mode)
  templates     JSONB NOT NULL DEFAULT '{}'::jsonb,   -- message texts per kind (link mode)
  plan_tier     TEXT NOT NULL DEFAULT 'trial' CHECK (plan_tier IN ('trial', 'basic', 'growth')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  gym_id        INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL,
  phone         TEXT,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'staff', 'trainer')),
  active        BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users (lower(email));

ALTER TABLE gyms ADD COLUMN IF NOT EXISTS platform_status TEXT NOT NULL DEFAULT 'active'
  CHECK (platform_status IN ('active', 'suspended', 'archived'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS platform_invoices (
  id            SERIAL PRIMARY KEY,
  gym_id        INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  plan_tier     TEXT NOT NULL CHECK (plan_tier IN ('basic', 'growth')),
  period_start  DATE NOT NULL,
  period_end    DATE NOT NULL CHECK (period_end >= period_start),
  due_on        DATE NOT NULL CHECK (due_on >= period_start),
  amount        INTEGER NOT NULL CHECK (amount > 0),
  paid_on       DATE,
  paid_method   TEXT CHECK (paid_method IN ('cash', 'upi', 'card', 'bank')),
  reference     TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((paid_on IS NULL) = (paid_method IS NULL)),
  UNIQUE (gym_id, period_start)
);
CREATE INDEX IF NOT EXISTS platform_invoices_unpaid ON platform_invoices (gym_id, due_on) WHERE paid_on IS NULL;

-- Public website traffic, grouped by day, browser, visit and page category.
CREATE TABLE IF NOT EXISTS website_traffic (
  view_date  DATE NOT NULL,
  visitor_id UUID NOT NULL,
  visit_id   UUID NOT NULL,
  page       TEXT NOT NULL CHECK (page IN ('home', 'login', 'demo', 'checkin', 'payment')),
  page_views BIGINT NOT NULL DEFAULT 1 CHECK (page_views > 0),
  PRIMARY KEY (view_date, visitor_id, visit_id, page)
);

CREATE TABLE IF NOT EXISTS plans (
  id            SERIAL PRIMARY KEY,
  gym_id        INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  duration_days INTEGER NOT NULL CHECK (duration_days > 0),
  price         INTEGER NOT NULL CHECK (price >= 0),
  description   TEXT,
  active        BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS plans_gym ON plans (gym_id);

CREATE TABLE IF NOT EXISTS members (
  id                SERIAL PRIMARY KEY,
  gym_id            INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  name              TEXT NOT NULL,
  phone             TEXT NOT NULL,
  email             TEXT,
  gender            TEXT CHECK (gender IN ('male', 'female', 'other')),
  dob               DATE,
  address           TEXT,
  emergency_contact TEXT,
  joined_on         DATE NOT NULL DEFAULT CURRENT_DATE,
  trainer_id        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (gym_id, phone)
);
CREATE INDEX IF NOT EXISTS members_gym ON members (gym_id);

CREATE TABLE IF NOT EXISTS memberships (
  id          SERIAL PRIMARY KEY,
  gym_id      INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  member_id   INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  plan_id     INTEGER REFERENCES plans(id) ON DELETE SET NULL,
  plan_name   TEXT NOT NULL,              -- snapshot, so renaming a plan never rewrites history
  start_date  DATE NOT NULL,
  end_date    DATE NOT NULL,
  price       INTEGER NOT NULL CHECK (price >= 0),
  discount    INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  amount      INTEGER NOT NULL CHECK (amount >= 0),   -- price - discount: what the member owes
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS memberships_member ON memberships (member_id, end_date DESC);
CREATE INDEX IF NOT EXISTS memberships_latest ON memberships (member_id, end_date DESC, id DESC);
CREATE INDEX IF NOT EXISTS memberships_gym_end ON memberships (gym_id, end_date);

CREATE TABLE IF NOT EXISTS payments (
  id            SERIAL PRIMARY KEY,
  gym_id        INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  member_id     INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  membership_id INTEGER REFERENCES memberships(id) ON DELETE SET NULL,
  amount        INTEGER NOT NULL CHECK (amount > 0),
  method        TEXT NOT NULL CHECK (method IN ('cash', 'upi', 'card', 'bank')),
  paid_on       DATE NOT NULL,
  receipt_no    TEXT NOT NULL,
  note          TEXT,
  received_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_gym_date ON payments (gym_id, paid_on);
CREATE INDEX IF NOT EXISTS payments_member ON payments (member_id);

CREATE TABLE IF NOT EXISTS attendance (
  id             SERIAL PRIMARY KEY,
  gym_id         INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  member_id      INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  check_in_date  DATE NOT NULL,
  checked_in_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  source         TEXT NOT NULL DEFAULT 'desk' CHECK (source IN ('desk', 'qr')),
  UNIQUE (member_id, check_in_date)
);
CREATE INDEX IF NOT EXISTS attendance_gym_date ON attendance (gym_id, check_in_date);

CREATE TABLE IF NOT EXISTS enquiries (
  id              SERIAL PRIMARY KEY,
  gym_id          INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  name            TEXT NOT NULL,
  phone           TEXT NOT NULL,
  source          TEXT NOT NULL DEFAULT 'walk_in' CHECK (source IN ('walk_in', 'phone', 'instagram', 'facebook', 'referral', 'google', 'other')),
  interested_in   TEXT,
  status          TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'follow_up', 'joined', 'lost')),
  next_follow_up  DATE,
  notes           TEXT,
  member_id       INTEGER REFERENCES members(id) ON DELETE SET NULL,
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS enquiries_gym ON enquiries (gym_id, status);

CREATE TABLE IF NOT EXISTS message_log (
  id          SERIAL PRIMARY KEY,
  gym_id      INTEGER NOT NULL REFERENCES gyms(id) ON DELETE CASCADE,
  member_id   INTEGER REFERENCES members(id) ON DELETE CASCADE,
  enquiry_id  INTEGER REFERENCES enquiries(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL,
  channel     TEXT NOT NULL CHECK (channel IN ('link', 'api')),
  phone       TEXT NOT NULL,
  body        TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'opened' CHECK (status IN ('opened', 'sent', 'failed')),
  error       TEXT,
  sent_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS message_log_gym ON message_log (gym_id, created_at DESC);
CREATE INDEX IF NOT EXISTS message_log_member ON message_log (member_id, created_at DESC);

-- One row per member with their latest plan, money owed and last visit.
-- Status (active / expiring / expired) depends on "today", so the API works it out per request.
CREATE OR REPLACE VIEW member_summary AS
SELECT
  m.*,
  lm.id         AS membership_id,
  lm.plan_id    AS current_plan_id,
  lm.plan_name  AS plan_name,
  lm.start_date AS plan_start,
  lm.end_date   AS plan_end,
  lm.price      AS plan_price,
  (COALESCE(bill.total, 0) - COALESCE(paid.total, 0))::int AS due,
  visit.last_visit
FROM members m
LEFT JOIN LATERAL (
  SELECT x.id, x.plan_id, x.plan_name, x.start_date, x.end_date, x.price
  FROM memberships x WHERE x.member_id = m.id
  ORDER BY x.end_date DESC, x.id DESC LIMIT 1
) lm ON true
LEFT JOIN LATERAL (SELECT SUM(amount) AS total FROM memberships WHERE member_id = m.id) bill ON true
LEFT JOIN LATERAL (SELECT SUM(amount) AS total FROM payments WHERE member_id = m.id) paid ON true
LEFT JOIN LATERAL (SELECT MAX(check_in_date) AS last_visit FROM attendance WHERE member_id = m.id) visit ON true;
