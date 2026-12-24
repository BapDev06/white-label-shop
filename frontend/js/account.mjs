import { $, api, formData, notice } from "./ui.mjs";
import { siteHome, siteLink, siteSlug } from "./site-shell.mjs";

const form = $("[data-auth]");
const status = $("#account-status");
const params = new URLSearchParams(location.search);
const next = params.get("next");
const destination = next === "manage" || next === "account"
  ? `/${next}`
  : /^\/shop\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\?[a-z0-9=&%-]+)?$/i.test(next ?? "") ? next : null;
const onward = destination ? `&next=${encodeURIComponent(next)}` : "";

if (params.get("registered") === "1") notice(status, "Đã tạo tài khoản. Bạn có thể đăng nhập.");
const alternate = form.dataset.auth === "login" ? "/register" : "/login";
$("[data-auth-alternate]").href = siteLink(onward ? `${alternate}?${onward.slice(1)}` : alternate);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("button[type='submit']", form);
  submit.disabled = true;
  notice(status);
  try {
    await api(`/api/${form.dataset.auth}`, { method: "POST", body: formData(form) });
    if (form.dataset.auth === "register") {
      location.assign(siteLink(`/login?registered=1${onward}`));
    } else {
      location.assign(siteLink(destination ?? (siteSlug ? siteHome() : "/home")));
    }
  } catch (error) {
    notice(status, error.message, true);
  } finally {
    submit.disabled = false;
  }
});
