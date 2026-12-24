import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js";

const SessionContext = createContext(null);
export const useSession = () => use(SessionContext);

const ToastContext = createContext(null);
export const useToast = () => use(ToastContext);

export function SessionProvider({ children }) {
  // undefined while loading, null for guests.
  const [user, setUser] = useState(undefined);
  const [config, setConfig] = useState({ preview: false, ai_advisor: false, banks: [] });

  const refresh = useCallback(async () => {
    try {
      setUser((await api("/me")).user);
    } catch {
      setUser(null);
    }
  }, []);
  const logout = useCallback(async () => {
    await api("/logout", { method: "POST" });
    setUser(null);
  }, []);

  useEffect(() => {
    refresh();
    api("/config").then(setConfig).catch(() => { /* The defaults keep optional features off. */ });
  }, [refresh]);

  const value = useMemo(() => ({ user, config, refresh, logout }), [user, config, refresh, logout]);
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const show = useCallback((message, { error = false } = {}) => {
    clearTimeout(timer.current);
    setToast({ message, error });
    timer.current = setTimeout(() => setToast(null), 3500);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && <p className={toast.error ? "toast error" : "toast"}>{toast.message}</p>}
      </div>
    </ToastContext>
  );
}
