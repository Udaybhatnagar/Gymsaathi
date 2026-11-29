import { HttpError } from './errors.js';

export function rateLimit(max, windowMs) {
  const hits = new Map();
  return (req, _res, next) => {
    const now = Date.now();
    const key = req.ip;
    const entry = hits.get(key);
    if (!entry || entry.until <= now) {
      if (hits.size >= 10000) {
        for (const [ip, record] of hits) {
          if (record.until <= now) hits.delete(ip);
        }
        if (hits.size >= 10000) throw new HttpError(429, 'Too many requests. Please try again shortly.');
      }
      hits.set(key, { until: now + windowMs, count: 1 });
    } else if (++entry.count > max) {
      throw new HttpError(429, 'Too many tries. Please try again later.');
    }
    next();
  };
}
