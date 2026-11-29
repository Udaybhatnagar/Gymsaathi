export function isLoopback(hostname) {
  return /^(localhost|.+\.localhost|127\..*|\[::1\]|0\.0\.0\.0)$/i.test(hostname);
}

export function checkinUrl(gym, currentOrigin) {
  let origin = currentOrigin;
  try {
    const configured = new URL(gym.app_url);
    if (['http:', 'https:'].includes(configured.protocol) && !isLoopback(configured.hostname)) origin = configured.origin;
  } catch {
    // Fall back to the address serving the current page.
  }
  return new URL(`/checkin/${encodeURIComponent(gym.slug)}`, origin);
}
