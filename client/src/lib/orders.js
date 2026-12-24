// Lets a guest reopen an order placed in this browser session without typing the phone number again.
const key = (slug, id) => `wls:order:${slug}:${id}`;

export function rememberOrder(slug, id, phone) {
  try { sessionStorage.setItem(key(slug, id), phone); } catch { /* The customer can still enter the number. */ }
}

export function rememberedPhone(slug, id) {
  try { return sessionStorage.getItem(key(slug, id)) ?? ""; } catch { return ""; }
}
