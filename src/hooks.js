import { useCallback, useEffect, useRef, useState } from 'react';

/** Current hash route, e.g. "#/reports" -> "/reports". */
export function useHashRoute() {
  const read = () => (typeof location !== 'undefined' ? location.hash.replace(/^#/, '') || '/' : '/');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onHash = () => setRoute(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

export function navigate(path) {
  if (location.hash !== `#${path}`) location.hash = path;
}

/**
 * Streaming AI call with Stop. `run(provider, args)` resolves with
 * { text, stopReason } or { error } (never throws). Aborts on unmount.
 */
export function useStream() {
  const [status, setStatus] = useState('idle'); // idle | running | done | error
  const [output, setOutput] = useState('');
  const [error, setError] = useState(null);
  const ctrlRef = useRef(null);
  useEffect(() => () => ctrlRef.current?.abort(), []);

  const run = useCallback(async (provider, args) => {
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setOutput('');
    setError(null);
    setStatus('running');
    try {
      const res = await provider.stream({ ...args, signal: ctrl.signal, onText: (t) => setOutput((o) => o + t) });
      setStatus('done');
      return res;
    } catch (err) {
      if (err?.kind === 'aborted') {
        setStatus('done');
        return { stopped: true, text: '' };
      }
      setError(err);
      setStatus('error');
      return { error: err };
    } finally {
      if (ctrlRef.current === ctrl) ctrlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => ctrlRef.current?.abort(), []);
  const reset = useCallback(() => {
    ctrlRef.current?.abort();
    setStatus('idle');
    setOutput('');
    setError(null);
  }, []);
  return { status, output, error, run, stop, reset };
}

/** Run `fn` after `deps` have been stable for `ms`. */
export function useDebouncedEffect(fn, deps, ms = 400) {
  useEffect(() => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
