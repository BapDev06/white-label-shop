import { $, api, formData, notice } from "./ui.mjs";

const form = $("[data-auth]");
const status = $("#account-status");
const params = new URLSearchParams(location.search);
const manage = params.get("next") === "manage";

if (params.get("registered") === "1") notice(status, "Đã tạo tài khoản. Bạn có thể đăng nhập.");
if (manage && form.dataset.auth === "login") $("a[href='/register']").href = "/register?next=manage";

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = $("button[type='submit']", form);
  submit.disabled = true;
  notice(status);
  try {
    await api(`/api/${form.dataset.auth}`, { method: "POST", body: formData(form) });
    if (form.dataset.auth === "register") {
      location.assign(manage ? "/login?registered=1&next=manage" : "/login?registered=1");
    } else {
      location.assign(manage ? "/manage" : "/home");
    }
  } catch (error) {
    notice(status, error.message, true);
  } finally {
    submit.disabled = false;
  }
});
