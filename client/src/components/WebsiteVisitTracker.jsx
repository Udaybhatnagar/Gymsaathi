import { useEffect, useRef } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { api } from '../lib/api.js';

const TRAFFIC_KEY = 'gs_website_traffic';
const MOBILE_WORKSPACE_KEY = 'gs_mobile_workspace';
const VISIT_TIMEOUT = 30 * 60 * 1000;
let browserActivity;

function identifyVisit() {
  try {
    browserActivity = JSON.parse(localStorage.getItem(TRAFFIC_KEY)) || browserActivity;
  } catch {
    // Tracking still works in memory when browser storage is unavailable.
  }

  const now = Date.now();
  const idle = now - browserActivity?.lastSeen;
  browserActivity = {
    visitor_id: browserActivity?.visitor_id || crypto.randomUUID(),
    visit_id: browserActivity?.visit_id && idle >= 0 && idle < VISIT_TIMEOUT
      ? browserActivity.visit_id
      : crypto.randomUUID(),
    lastSeen: now,
  };

  try {
    localStorage.setItem(TRAFFIC_KEY, JSON.stringify(browserActivity));
  } catch {
    // The in-memory identifier covers the current page session.
  }
  const { visitor_id, visit_id } = browserActivity;
  return { visitor_id, visit_id };
}

function publicPage(pathname, params) {
  if (matchPath('/', pathname)) return 'home';
  if (matchPath('/login', pathname)) return params.get('demo') === '1' ? 'demo' : 'login';
  if (matchPath('/checkin/:slug', pathname)) return 'checkin';
  if (matchPath('/pay/:slug', pathname)) return 'payment';
  return null;
}

export default function WebsiteVisitTracker() {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const page = publicPage(pathname, params);
  const isMobileWorkspace = params.get('mobile_workspace') === '1';
  const current = useRef(null);
  const embedded = useRef(false);

  useEffect(() => {
    // The native app opens this entry point to pass its session to the embedded workspace.
    if (isMobileWorkspace) embedded.current = true;
    try {
      if (isMobileWorkspace) sessionStorage.setItem(MOBILE_WORKSPACE_KEY, '1');
      if (sessionStorage.getItem(MOBILE_WORKSPACE_KEY) === '1') embedded.current = true;
    } catch {
      // The flag still applies to the current document without session storage.
    }
    if (embedded.current) return;

    const previous = current.current;
    if (!previous || previous.pathname !== pathname || previous.page !== page) {
      current.current = { pathname, page, sent: false };
    }
    if (!page) return;

    const navigation = current.current;
    const record = () => {
      if (navigation.sent || document.visibilityState !== 'visible') return;
      navigation.sent = true;
      if (!globalThis.crypto?.randomUUID) return;

      api.post('/public/traffic', { page, ...identifyVisit() }, { useGymSession: false, keepalive: true })
        .catch(() => {});
    };

    record();
    document.addEventListener('visibilitychange', record);
    return () => document.removeEventListener('visibilitychange', record);
  }, [pathname, page, isMobileWorkspace]);

  return null;
}
