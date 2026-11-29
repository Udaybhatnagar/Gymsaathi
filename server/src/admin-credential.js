import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

const password = randomBytes(24).toString('base64url');
const hash = await bcrypt.hash(password, 12);
console.log(`Admin password (store privately): ${password}`);
console.log(`PLATFORM_ADMIN_PASSWORD_HASH='${hash}'`);
