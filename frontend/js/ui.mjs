export const $ = (selector, root = document) => root.querySelector(selector);

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
export const money = (amount) => currency.format(amount);

export async function api(path, { method = "GET", body, signal } = {}) {
  const options = { method, signal };
  if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok || (response.status !== 204 && data === null)) {
    const error = new Error(data?.message ?? "Không thể tải dữ liệu. Vui lòng thử lại.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export function make(tag, className = "", text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = text;
  return element;
}

export function button(text, action, className = "") {
  const element = make("button", className, text);
  element.type = "button";
  element.addEventListener("click", action);
  return element;
}

export function notice(element, message = "", error = false) {
  element.textContent = message;
  element.classList.toggle("error", error);
}

export function formData(form) {
  return Object.fromEntries(new FormData(form));
}

export function pages(element, page, total, pageSize) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  element.hidden = last <= 1 && page === 1;
  $("[data-page='-1']", element).disabled = page <= 1;
  $("[data-page='1']", element).disabled = page >= last;
  $("span", element).textContent = `Trang ${page} / ${last}`;
}
