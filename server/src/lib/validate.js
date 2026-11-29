import { badRequest } from './errors.js';

// Small, dependency-free validators. Each returns the cleaned value or throws a 400.

const isBlank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

export function str(v, field, { required = false, max = 200 } = {}) {
  if (isBlank(v)) {
    if (required) throw badRequest(`${field} is required.`);
    return null;
  }
  const s = String(v).trim();
  if (s.length > max) throw badRequest(`${field} must be at most ${max} characters.`);
  return s;
}

export function int(v, field, { required = false, min = -Infinity, max = Infinity, def = null } = {}) {
  if (isBlank(v)) {
    if (required) throw badRequest(`${field} is required.`);
    return def;
  }
  const n = Number(v);
  if (!Number.isInteger(n)) throw badRequest(`${field} must be a whole number.`);
  if (n < min) throw badRequest(`${field} must be at least ${min}.`);
  if (n > max) throw badRequest(`${field} must be at most ${max}.`);
  return n;
}

export function date(v, field, { required = false } = {}) {
  if (isBlank(v)) {
    if (required) throw badRequest(`${field} is required.`);
    return null;
  }
  const s = String(v).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s))) {
    throw badRequest(`${field} must be a valid date (YYYY-MM-DD).`);
  }
  return s;
}

export function month(v, field) {
  if (isBlank(v)) return null;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(v))) throw badRequest(`${field} must look like 2026-11.`);
  return String(v);
}

export function oneOf(v, field, options, { required = false, def = null } = {}) {
  if (isBlank(v)) {
    if (required) throw badRequest(`${field} is required.`);
    return def;
  }
  if (!options.includes(v)) throw badRequest(`${field} must be one of: ${options.join(', ')}.`);
  return v;
}

/** Indian mobile number -> 10 digits. Accepts +91, 0 or spaces. */
export function phone(v, field = 'Phone', { required = false } = {}) {
  if (isBlank(v)) {
    if (required) throw badRequest(`${field} is required.`);
    return null;
  }
  let digits = String(v).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  if (!/^[6-9]\d{9}$/.test(digits)) throw badRequest(`${field} must be a valid 10-digit mobile number.`);
  return digits;
}

export function email(v, field = 'Email', { required = false } = {}) {
  const s = str(v, field, { required, max: 254 });
  if (s === null) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw badRequest(`${field} is not a valid email address.`);
  return s.toLowerCase();
}

export function bool(v, def = null) {
  if (v === undefined || v === null || v === '') return def;
  return v === true || v === 'true' || v === 1 || v === '1';
}

export function idParam(v, field = 'id') {
  return int(v, field, { required: true, min: 1 });
}

export function page(q) {
  const p = int(q.page, 'page', { min: 1, def: 1 });
  const limit = int(q.limit, 'limit', { min: 1, max: 200, def: 25 });
  return { page: p, limit, offset: (p - 1) * limit };
}
