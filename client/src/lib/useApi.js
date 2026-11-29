import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';

/**
 * Load data from the API and keep it fresh.
 * const { data, loading, error, reload } = useApi('/members', { status: 'all' });
 */
export function useApi(path, query, { enabled = true } = {}) {
  const [state, setState] = useState({ data: null, loading: enabled, error: null });
  const key = JSON.stringify([path, query]);
  const request = useRef(null);

  const load = useCallback(async () => {
    if (!enabled || !path) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await api.get(path, query, { signal: controller.signal });
      if (!controller.signal.aborted) setState({ data, loading: false, error: null });
    } catch (error) {
      if (!controller.signal.aborted) setState((s) => ({ ...s, loading: false, error }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  useEffect(() => {
    load();
    return () => request.current?.abort();
  }, [load]);

  return { ...state, reload: load, setData: (d) => setState((s) => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })) };
}

/** Debounce a fast-changing value (e.g. a search box). */
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
