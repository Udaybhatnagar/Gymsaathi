import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { DEMO_READ_ONLY, DEMO_SLUG } from '../lib/demo.js';

export function signToken(user) {
  return jwt.sign({ uid: user.id, gid: user.gym_id, role: user.role, ver: user.auth_version }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

// Keep the fast list endpoints scoped in their existing single data query.
export function activeGymScope(versionParameter) {
  return `SELECT u.gym_id FROM users u JOIN gyms g ON g.id = u.gym_id
           WHERE u.id = $1 AND u.gym_id = $2 AND u.active
             AND u.auth_version = ${versionParameter} AND NOT u.must_change_password
             AND g.platform_status = 'active'`;
}

function readSession(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw unauthorized();

  try {
    const session = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    if (!Number.isSafeInteger(session.uid) || session.uid < 1 || !Number.isSafeInteger(session.gid) || session.gid < 1) {
      throw unauthorized();
    }
    // Sessions from before the migration stay valid until their access is revoked.
    return { ...session, ver: session.ver ?? 0 };
  } catch {
    throw unauthorized('Your session has expired. Please log in again.');
  }
}

/** Routes using this middleware validate the active account in their data query. */
export function requireSession(req, _res, next) {
  req.session = readSession(req);
  next();
}

async function loadSessionUser(req) {
  const session = readSession(req);
  // Re-check the user on every request so deactivated staff lose access immediately.
  const { rows } = await query(
    `SELECT u.id, u.gym_id, u.role, u.name, u.email, u.phone, u.auth_version, u.must_change_password, u.staff_permissions, g.slug
       FROM users u JOIN gyms g ON g.id = u.gym_id
      WHERE u.id = $1 AND u.gym_id = $2 AND u.active AND u.auth_version = $3 AND g.platform_status = 'active'`,
    [session.uid, session.gid, session.ver],
  );
  const user = rows[0];
  if (!user) throw unauthorized('This account is no longer active.');
  if (user.slug === DEMO_SLUG && req.method !== 'GET' && req.method !== 'HEAD') throw forbidden(DEMO_READ_ONLY);
  return user;
}

/** Requires an active account and a permanent password. */
export async function requireAuth(req, _res, next) {
  const user = await loadSessionUser(req);
  if (user.must_change_password) throw forbidden('Set a new password before opening your gym.');
  req.user = { id: user.id, gymId: user.gym_id, role: user.role, name: user.name, email: user.email, staff_permissions: user.staff_permissions };
  next();
}

export async function requirePasswordSession(req, _res, next) {
  req.user = await loadSessionUser(req);
  next();
}

/** Allow only the given roles, e.g. requireRole('owner'). */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
