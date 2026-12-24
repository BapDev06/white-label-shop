import { $, api, make } from "./ui.mjs";

const query = new URLSearchParams(location.search);
const route = /^\/shop\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(location.pathname);
const selected = route?.[1] ?? query.get("shop");
export const siteSlug = selected && selected.length <= 60 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(selected) ? selected : null;
const preview = query.get("preview") === "1";
const year = new Date().getFullYear();
let branding;

export function siteHome() {
  return siteSlug ? `/shop/${siteSlug}${preview ? "?preview=1" : ""}` : "/";
}

export function siteLink(path) {
  if (!siteSlug) return path;
  const url = new URL(path, location.origin);
  if (url.origin !== location.origin || !["/account", "/login", "/register"].includes(url.pathname)) return path;
  url.searchParams.set("shop", siteSlug);
  if (preview) url.searchParams.set("preview", "1");
  return `${url.pathname}${url.search}${url.hash}`;
}

function applyLogo(element, shop) {
  element.textContent = shop.name.slice(0, 1).toUpperCase();
  if (!shop.logo_url) return;
  const image = make("img");
  image.src = shop.logo_url;
  image.alt = "";
  image.addEventListener("error", () => image.remove(), { once: true });
  element.append(image);
}

function setText(selector, value) {
  const element = $(selector);
  element.textContent = value ?? "";
  element.hidden = !value;
}

function setLink(selector, value, href) {
  setText(selector, value);
  if (value) $(selector).href = href;
}

function applyBranding(shop) {
  document.documentElement.style.setProperty("--brand", shop.accent);
  document.title = document.title.replace("White Label Shop", shop.name);
  $("#brand-name").textContent = shop.name;
  $("#footer-brand").textContent = shop.name;
  $("#footer-copyright").textContent = `© ${year} ${shop.name}`;
  applyLogo($("#brand-mark"), shop);
  applyLogo($("#footer-brand-mark"), shop);
  setText("#footer-description", shop.description);

  const { header_message, contact_email, contact_phone, contact_address, opening_hours, social_url } = shop.public_details ?? {};
  const phoneHref = `tel:${(contact_phone ?? "").replace(/[^\d+]/g, "")}`;
  const mailHref = `mailto:${encodeURIComponent(contact_email ?? "").replace(/%40/g, "@")}`;
  setText("#site-announcement", header_message);
  setLink("#header-hotline", contact_phone ? `Hotline ${contact_phone}` : "", phoneHref);
  $("#site-utility").hidden = !header_message && !contact_phone;
  setLink("#footer-phone", contact_phone, phoneHref);
  setLink("#footer-email", contact_email, mailHref);
  setText("#footer-address", contact_address);
  setText("#footer-hours", opening_hours);
  setLink("#footer-social", /^https?:\/\//i.test(social_url ?? "") ? "Mạng xã hội" : "", social_url);
  $("#footer-contact").hidden = ![contact_phone, contact_email, contact_address, opening_hours, !$("#footer-social").hidden].some(Boolean);
}

export function getSiteShop() {
  if (!branding) {
    branding = siteSlug
      ? api(`/api/shops/${siteSlug}`).then(({ shop }) => { applyBranding(shop); return shop; })
      : Promise.resolve(null);
  }
  return branding;
}

for (const link of document.querySelectorAll("[data-site-home]")) link.href = siteHome();
for (const link of document.querySelectorAll("[data-site-context]")) link.href = siteLink(link.getAttribute("href"));
if (siteSlug) {
  const catalog = route ? "#catalog" : `${siteHome()}#catalog`;
  for (const link of document.querySelectorAll("[data-site-catalog]")) {
    link.href = catalog;
    if (!route) link.hidden = false;
  }
}
$("#footer-copyright").textContent = `© ${year} White Label Shop`;
$("#preview-note").hidden = !preview;
getSiteShop().catch(() => { /* The page can fall back to the platform header. */ });
