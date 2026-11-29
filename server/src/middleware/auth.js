import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { DEMO_READ_ONLY, DEMO_SLUG } from '../lib/demo.js';

export function signToken(user) {
  return jwt.sign({ uid: user.id, gid: user.gym_id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

function readSession(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw unauthorized();

  try {
    return jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw unauthorized('Your session has expired. Please log in again.');
  }
}

/** Routes using this middleware validate the active account in their data query. */
export function requireSession(req, _res, next) {
  req.session = readSession(req);
  next();
}

/** Requires a valid login token and an active account. */
export async function requireAuth(req, _res, next) {
  const session = readSession(req);
  // Re-check the user on every request so deactivated staff lose access immediately.
  const { rows } = await query(
    `SELECT u.id, u.gym_id, u.role, u.name, u.email, g.slug
       FROM users u JOIN gyms g ON g.id = u.gym_id
      WHERE u.id = $1 AND u.gym_id = $2 AND u.active`,
    [session.uid, session.gid],
  );
  const user = rows[0];
  if (!user) throw unauthorized('This account is no longer active.');
  if (user.slug === DEMO_SLUG && req.method !== 'GET' && req.method !== 'HEAD') throw forbidden(DEMO_READ_ONLY);

  req.user = { id: user.id, gymId: user.gym_id, role: user.role, name: user.name, email: user.email };
  next();
}

/** Allow only the given roles, e.g. requireRole('owner'). */
export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}
