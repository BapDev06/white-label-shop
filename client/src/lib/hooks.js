import { useCallback, useEffect, useState } from "react";
import { api } from "./api.js";

/** Loads a GET endpoint. Data from the previous path stays visible while the next one loads. */
export function useRequest(path) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(path) });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return setState({ data: null, error: null, loading: false });
    const request = new AbortController();
    setState((previous) => ({ ...previous, error: null, loading: true }));
    api(path, { signal: request.signal })
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((error) => { if (!request.signal.aborted) setState({ data: null, error, loading: false }); });
    return () => request.abort();
  }, [path, version]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  return { ...state, reload };
}

export function useTitle(title) {
  useEffect(() => { if (title) document.title = title; }, [title]);
}

function readStored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

/** State kept in localStorage and shared between tabs. It still works in memory when storage is blocked. */
export function useStoredState(key, fallback) {
  const [value, setValue] = useState(() => readStored(key, fallback));

  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Kept in memory only. */ }
  }, [key, value]);

  useEffect(() => {
    const sync = (event) => { if (event.key === key && event.newValue) setValue(JSON.parse(event.newValue)); };
    addEventListener("storage", sync);
    return () => removeEventListener("storage", sync);
  }, [key]);

  return [value, setValue];
}

/** Wraps an async action with pending and error state for buttons and forms. */
export function useAction(action) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  async function run(...values) {
    setPending(true);
    setError(null);
    try {
      return await action(...values);
    } catch (failure) {
      setError(failure);
    } finally {
      setPending(false);
    }
  }
  return { run, pending, error, setError };
}
