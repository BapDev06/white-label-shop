import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { ErrorNote, Field } from "../components/ui.jsx";
import { api, formValues } from "../lib/api.js";
import { useAction, useTitle } from "../lib/hooks.js";
import { useSession } from "../lib/session.jsx";

/** Only paths inside this site are accepted, so a crafted link cannot send people elsewhere after login. */
function safeNext(value) {
  if (!value?.startsWith("/")) return "/";
  const url = new URL(value, location.origin);
  return url.origin === location.origin ? url.pathname + url.search : "/";
}

function AuthPage({ title, submitLabel, onSubmit, alternate, children }) {
  useTitle(`${title} · White Label Shop`);
  const [params] = useSearchParams();
  const { user, refresh } = useSession();
  const navigate = useNavigate();
  const [done, setDone] = useState(false);
  const next = safeNext(params.get("next"));
  const { run, pending, error } = useAction(async (values) => {
    await onSubmit(values);
    setDone(true);
    await refresh();
    navigate(next, { replace: true });
  });
  if (user && !done) return <Navigate to={next} replace />;
  return (
    <div className="auth-page">
      <form className="auth-form" onSubmit={(event) => { event.preventDefault(); run(formValues(event.currentTarget)); }}>
        <h1>{title}</h1>
        {children}
        <ErrorNote error={error} />
        <button type="submit" className="button primary large block" disabled={pending}>{submitLabel}</button>
        <p className="muted">{alternate.text} <Link to={`${alternate.to}?${params}`}>{alternate.label}</Link></p>
      </form>
    </div>
  );
}

const login = (values) => api("/login", { method: "POST", body: { email: values.email, password: values.password } });

export function Login() {
  return (
    <AuthPage title="Đăng nhập" submitLabel="Đăng nhập" onSubmit={login} alternate={{ text: "Chưa có tài khoản?", to: "/register", label: "Tạo tài khoản" }}>
      <Field label="Email"><input type="email" name="email" autoComplete="username" maxLength={100} required autoFocus /></Field>
      <Field label="Mật khẩu"><input type="password" name="password" autoComplete="current-password" maxLength={510} required /></Field>
    </AuthPage>
  );
}

export function Register() {
  async function register(values) {
    await api("/register", { method: "POST", body: values });
    await login(values);
  }
  return (
    <AuthPage title="Tạo tài khoản" submitLabel="Tạo tài khoản" onSubmit={register} alternate={{ text: "Đã có tài khoản?", to: "/login", label: "Đăng nhập" }}>
      <Field label="Họ tên"><input name="name" autoComplete="name" maxLength={100} required autoFocus /></Field>
      <Field label="Email"><input type="email" name="email" autoComplete="username" maxLength={100} required /></Field>
      <Field label="Mật khẩu" hint="Từ 8 ký tự trở lên."><input type="password" name="password" autoComplete="new-password" minLength={8} maxLength={128} required /></Field>
    </AuthPage>
  );
}
