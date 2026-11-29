import bcrypt from 'bcryptjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, tx } from './db.js';
import { migrate } from './migrate.js';
import { addDays, today as todayIST } from './lib/dates.js';
import { DEMO_LOGIN, DEMO_SLUG } from './lib/demo.js';

const users = [
  { name: 'Demo Owner', email: DEMO_LOGIN.email, role: 'owner' },
  { name: 'Front Desk', email: 'desk@gymsaathi.in', role: 'staff' },
  { name: 'Ravi (Trainer)', email: 'ravi@gymsaathi.in', role: 'trainer' },
  { name: 'Meena (Trainer)', email: 'meena@gymsaathi.in', role: 'trainer' },
];
const plans = [
  { name: 'Monthly', duration_days: 30, price: 1000 },
  { name: 'Quarterly', duration_days: 90, price: 2700 },
  { name: 'Half-yearly', duration_days: 180, price: 5000 },
  { name: 'Yearly', duration_days: 365, price: 9000 },
  { name: 'Monthly + Personal Training', duration_days: 30, price: 4000 },
];
const firstNames = ['Rahul', 'Ayesha', 'Vikas', 'Neha', 'Arjun', 'Priya', 'Mohit', 'Sakshi', 'Sameer', 'Tanvi', 'Karan', 'Pooja', 'Deepak', 'Ritika', 'Imran', 'Anjali', 'Rohit', 'Sana', 'Aman', 'Shruti', 'Faizan', 'Kavya', 'Nitin', 'Nidhi', 'Saurabh', 'Mehak', 'Ankit', 'Simran', 'Harsh', 'Aditi'];
const lastNames = ['Sharma', 'Khan', 'Gupta', 'Singh', 'Malik', 'Yadav', 'Jain', 'Saxena', 'Verma', 'Qureshi', 'Mishra', 'Bansal'];
const samplePhone = (number) => String(number).padStart(10, '0');

function makeFixtures(today) {
  const members = [];
  const memberships = [];
  const payments = [];
  const visits = [];
  const leads = [];
  const sources = ['walk_in', 'instagram', 'phone', 'referral', 'google', 'facebook'];
  const interests = ['Weight loss', 'Muscle gain', 'Zumba', 'Personal training', 'General fitness', 'Cardio'];
  const statuses = ['new', 'follow_up', 'joined', 'lost', 'follow_up'];
  const methods = ['upi', 'cash', 'upi', 'card'];

  const now = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour12: false });
  for (let i = 0; i < 90; i++) {
    const phone = samplePhone(i + 1);
    const isNew = i % 11 === 0;
    const hadPriorPlan = !isNew && i % 4 !== 0;
    const plan = isNew || i % 5 < 2 ? plans[0] : plans[i % plans.length];
    const daysIntoPlan = isNew ? i % 8 : i % 4 === 0 ? plan.duration_days + (i % 19) : 3 + (i * 19) % plan.duration_days;
    const start = addDays(today, -daysIntoPlan);
    const joinedOn = hadPriorPlan ? addDays(start, -30) : start;
    const end = addDays(start, plan.duration_days - 1);
    const trainer = i % 5 === 0 ? users[2 + (i % 2)].email : null;
    members.push({
      name: `${firstNames[i % firstNames.length]} ${lastNames[(i * 7 + Math.floor(i / firstNames.length)) % lastNames.length]}`,
      phone,
      gender: i % 2 ? 'female' : 'male',
      joined_on: joinedOn,
      trainer,
    });

    if (i % 17 === 16) continue;

    if (hadPriorPlan) {
      memberships.push({ phone, plan_name: 'Monthly', start_date: joinedOn, end_date: addDays(start, -1), discount: 0 });
      payments.push({ phone, start_date: joinedOn, paid_on: joinedOn, amount: 1000, method: methods[i % methods.length] });
    }

    const discount = i % 9 === 0 ? Math.round(plan.price * 0.1) : 0;
    const bill = plan.price - discount;
    memberships.push({ phone, plan_name: plan.name, start_date: start, end_date: end, discount });
    if (i % 13 !== 12) {
      payments.push({
        phone, start_date: start, paid_on: i % 12 === 0 ? today : start,
        amount: i % 7 === 0 ? Math.round(bill / 2) : bill, method: methods[i % methods.length],
      });
    }

    for (let day = 0; day < 46; day++) {
      const date = addDays(today, -day);
      if (date < joinedOn || date > end || (i % 8 === 0 && day < 10) || (i * 7 + day * 3) % 9 < 4) continue;
      const hour = String(i % 3 === 0 ? 18 : 6 + (i % 5)).padStart(2, '0');
      const time = `${hour}:${String((i * 11) % 60).padStart(2, '0')}:00`;
      const checkedIn = day === 0 && time > now ? now : time;
      visits.push({ phone, check_in_date: date, checked_in_at: `${date}T${checkedIn}+05:30`, source: i % 3 === 0 ? 'qr' : 'desk' });
    }
  }

  for (let i = 0; i < 28; i++) {
    const status = statuses[i % statuses.length];
    leads.push({
      name: `${firstNames[(i + 12) % firstNames.length]} ${lastNames[(i * 5 + 3) % lastNames.length]}`,
      phone: samplePhone(100 + i),
      source: sources[i % sources.length],
      interested_in: interests[(i * 5) % interests.length],
      status,
      next_follow_up: ['new', 'follow_up'].includes(status) ? addDays(today, (i % 9) - 4) : null,
      created_at: `${addDays(today, -(i % 22))}T10:00:00+05:30`,
    });
  }

  for (const [i, payment] of payments.entries()) {
    payment.receipt_no = `R-${String(i + 1).padStart(5, '0')}`;
  }
  return { members, memberships, payments, visits, leads };
}

export async function seed({ reset = false } = {}) {
  const { rows: [{ ready }] } = await pool.query("SELECT to_regclass('gyms') IS NOT NULL AS ready");
  if (!ready) await migrate();

  return tx(async (db) => {
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [DEMO_SLUG]);
    const { rows: [existing] } = await db.query(
      `SELECT g.id, u.id AS owner_id, u.role, u.active, u.password_hash,
              (SELECT COUNT(*) FROM members WHERE gym_id = g.id) AS member_count
         FROM gyms g LEFT JOIN users u ON u.gym_id = g.id AND lower(u.email) = $2
        WHERE g.slug = $1`,
      [DEMO_SLUG, DEMO_LOGIN.email],
    );
    if (existing && !existing.owner_id) throw new Error('Demo gym exists without its expected demo account.');
    if (existing && !reset) {
      if (!existing.member_count) throw new Error('Demo gym is empty. Run seed with --reset to recreate its sample records.');
      if (!existing.active || existing.role !== 'owner' || !(await bcrypt.compare(DEMO_LOGIN.password, existing.password_hash))) {
        const hash = await bcrypt.hash(DEMO_LOGIN.password, 10);
        await db.query("UPDATE users SET active = true, role = 'owner', password_hash = $1 WHERE id = $2", [hash, existing.owner_id]);
      }
      return existing.member_count;
    }
    if (existing) await db.query('DELETE FROM gyms WHERE id = $1 AND slug = $2', [existing.id, DEMO_SLUG]);

    const fixtures = makeFixtures(todayIST());
    const hash = await bcrypt.hash(DEMO_LOGIN.password, 10);
    const { rows: [{ id: gymId }] } = await db.query(
      `INSERT INTO gyms (name, slug, email, city, plan_tier, receipt_seq)
       VALUES ('Demo Fitness Club', $1, $2, 'Moradabad', 'growth', $3) RETURNING id`,
      [DEMO_SLUG, DEMO_LOGIN.email, fixtures.payments.length],
    );

    // Insert each set as a batch so setup also completes quickly with a remote database.
    await db.query(
      `INSERT INTO users (gym_id, name, email, role, password_hash)
       SELECT $1, name, email, role, $3
         FROM json_to_recordset($2::json) AS u(name text, email text, role text)`,
      [gymId, JSON.stringify(users), hash],
    );
    await db.query(
      `INSERT INTO plans (gym_id, name, duration_days, price)
       SELECT $1, name, duration_days, price
         FROM json_to_recordset($2::json) AS p(name text, duration_days integer, price integer)`,
      [gymId, JSON.stringify(plans)],
    );
    await db.query(
      `INSERT INTO members (gym_id, name, phone, gender, joined_on, trainer_id)
       SELECT $1, m.name, m.phone, m.gender, m.joined_on, u.id
         FROM json_to_recordset($2::json) AS m(name text, phone text, gender text, joined_on date, trainer text)
         LEFT JOIN users u ON u.gym_id = $1 AND u.email = m.trainer`,
      [gymId, JSON.stringify(fixtures.members)],
    );
    await db.query(
      `INSERT INTO memberships (gym_id, member_id, plan_id, plan_name, start_date, end_date, price, discount, amount)
       SELECT $1, m.id, p.id, p.name, s.start_date, s.end_date, p.price, s.discount, p.price - s.discount
         FROM json_to_recordset($2::json) AS s(phone text, plan_name text, start_date date, end_date date, discount integer)
         JOIN members m ON m.gym_id = $1 AND m.phone = s.phone
         JOIN plans p ON p.gym_id = $1 AND p.name = s.plan_name`,
      [gymId, JSON.stringify(fixtures.memberships)],
    );
    await db.query(
      `INSERT INTO payments (gym_id, member_id, membership_id, amount, method, paid_on, receipt_no)
       SELECT $1, m.id, s.id, p.amount, p.method, p.paid_on, p.receipt_no
         FROM json_to_recordset($2::json) AS p(phone text, start_date date, amount integer, method text, paid_on date, receipt_no text)
         JOIN members m ON m.gym_id = $1 AND m.phone = p.phone
         JOIN memberships s ON s.gym_id = $1 AND s.member_id = m.id AND s.start_date = p.start_date`,
      [gymId, JSON.stringify(fixtures.payments)],
    );
    await db.query(
      `INSERT INTO attendance (gym_id, member_id, check_in_date, checked_in_at, source)
       SELECT $1, m.id, v.check_in_date, v.checked_in_at, v.source
         FROM json_to_recordset($2::json) AS v(phone text, check_in_date date, checked_in_at timestamptz, source text)
         JOIN members m ON m.gym_id = $1 AND m.phone = v.phone`,
      [gymId, JSON.stringify(fixtures.visits)],
    );
    await db.query(
      `INSERT INTO enquiries (gym_id, name, phone, source, interested_in, status, next_follow_up, created_at, updated_at)
       SELECT $1, name, phone, source, interested_in, status, next_follow_up, created_at, created_at
         FROM json_to_recordset($2::json) AS l(name text, phone text, source text, interested_in text, status text, next_follow_up date, created_at timestamptz)`,
      [gymId, JSON.stringify(fixtures.leads)],
    );
    return fixtures.members.length;
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  seed({ reset: process.argv.includes('--reset') })
    .then((count) => console.log(`Demo gym ready with ${count} sample members. Log in with ${DEMO_LOGIN.email} / ${DEMO_LOGIN.password}`))
    .catch((error) => {
      console.error('Demo setup failed:', error.message);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}