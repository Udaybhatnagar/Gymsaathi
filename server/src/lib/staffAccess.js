import { badRequest, forbidden } from './errors.js';

export const STAFF_ACCESS = [
  { key: 'manage_members', label: 'Add and edit members', detail: 'Update member details and add or renew memberships.' },
  { key: 'record_payments', label: 'Record payments', detail: 'Record standalone fees and fees collected with a membership.' },
  { key: 'manage_attendance', label: 'Manage attendance', detail: 'Check members in manually and undo check-ins.' },
  { key: 'manage_leads', label: 'Manage leads', detail: 'Add enquiries and update follow-ups.' },
  { key: 'view_reports', label: 'View reports', detail: 'Open the dedicated Reports page.' },
  { key: 'edit_gym_details', label: 'Edit gym details', detail: 'Update the gym profile and tax details.' },
  { key: 'change_upi_id', label: 'Change payment UPI ID', detail: 'Change where payments made through the gym’s UPI link go.' },
  { key: 'manage_plans', label: 'Manage membership plans', detail: 'Create, edit and archive plans.' },
];

const keys = STAFF_ACCESS.map(({ key }) => key);
const legacyAccess = ['manage_members', 'record_payments', 'manage_attendance', 'manage_leads', 'view_reports'];

export function staffAccess(user) {
  return user.role === 'owner' ? keys : user.staff_permissions ?? legacyAccess;
}

export function validateStaffAccess(value) {
  if (!Array.isArray(value) || value.length > keys.length ||
      value.some((key) => !keys.includes(key)) || new Set(value).size !== value.length) {
    throw badRequest('Choose valid staff permissions.');
  }
  return value;
}

export function assertStaffAccess(user, key) {
  if (user.role !== 'owner' && !staffAccess(user).includes(key)) {
    throw forbidden('Your gym owner has not enabled this access.');
  }
}

export function requireStaffAccess(...permissions) {
  return (req, _res, next) => {
    for (const key of permissions) assertStaffAccess(req.user, key);
    next();
  };
}
