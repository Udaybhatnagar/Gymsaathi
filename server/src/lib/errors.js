export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export const badRequest = (msg, details) => new HttpError(400, msg, details);
export const unauthorized = (msg = 'Please log in again.') => new HttpError(401, msg);
export const forbidden = (msg = 'You do not have permission to do this.') => new HttpError(403, msg);
export const notFound = (what = 'Record') => new HttpError(404, `${what} not found.`);
export const conflict = (msg) => new HttpError(409, msg);

// Friendly messages for the unique constraints in schema.sql
const UNIQUE_MESSAGES = {
  users_email_unique: 'An account with this email already exists.',
  gyms_slug_key: 'That QR link name is already in use.',
  platform_invoices_gym_id_period_start_key: 'This billing period already exists.',
  members_gym_id_phone_key: 'A member with this phone number already exists.',
  attendance_member_id_check_in_date_key: 'Already checked in today.',
};

/** Express error handler — must be registered last. */
export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, details: err.details });
  }
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }
  if (err?.code === '23505') {
    return res.status(409).json({ error: UNIQUE_MESSAGES[err.constraint] || 'This record already exists.' });
  }
  if (err?.code === '23503') {
    return res.status(400).json({ error: 'This refers to a record that does not exist.' });
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
}
