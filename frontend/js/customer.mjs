import { $, api, button, make, money, notice, orderDate, orderStatuses, pages, productPicture } from "./ui.mjs";
import { siteHome, siteLink } from "./site-shell.mjs";

const status = $("#customer-status");
const content = $("#customer-content");
const pagination = $("#customer-pages");
const controls = document.querySelectorAll("[data-view]");
const steps = ["pending", "processing", "shipping", "completed"];
const initialView = new URLSearchParams(location.search).get("tab");
let view = initialView === "favorites" ? "favorites" : "orders";
let page = 1;
let pendingAnchor = location.hash.slice(1);
let activeRequest;

function showError(error) {
  if (error.status === 401) location.replace(siteLink("/login?next=account"));
  else notice(status, error.message, true);
}

function progress(order) {
  const current = steps.indexOf(order.status);
  const track = make("ol", "order-progress");
  track.setAttribute("aria-label", "Tiến trình đơn hàng");
  for (const [index, step] of steps.entries()) {
    const node = make("li", index <= current ? "reached" : "", orderStatuses[step]);
    if (index === current) node.setAttribute("aria-current", "step");
    track.append(node);
  }
  return track;
}

function orderCard(order) {
  const card = make("article", "panel customer-order stack");
  card.id = `order-${order.id}`;
  const heading = make("div", "section-heading");
  const title = make("div", "stack compact");
  const shop = make("a", "order-shop", order.shop_name);
  shop.href = `/shop/${encodeURIComponent(order.shop_slug)}`;
  title.append(shop, make("h3", "", `Đơn #${order.id}`));
  const badge = make("span", "badge", orderStatuses[order.status]);
  badge.dataset.status = order.status;
  heading.append(title, badge);

  const items = make("ul", "purchase-items");
  for (const item of order.items) {
    const line = make("li", "section-heading");
    line.append(make("span", "", `${item.quantity} × ${item.product_name}`), make("strong", "", money(item.unit_price * item.quantity)));
    items.append(line);
  }
  const total = make("div", "section-heading order-total");
  total.append(make("span", "muted", orderDate(order.created_at)), make("strong", "price", money(order.total_price)));
  card.append(heading);
  if (order.status !== "cancelled") card.append(progress(order));
  card.append(items, total, make("p", "description muted", `Giao đến ${order.shipping_address}`));

  if (order.status === "pending") {
    const cancel = button("Hủy đơn hàng", async () => {
      if (!confirm(`Hủy đơn #${order.id}?`)) return;
      cancel.disabled = true;
      try {
        await api(`/api/account/orders/${order.id}/cancel`, { method: "POST" });
        await loadView();
      } catch (error) {
        showError(error);
      } finally {
        cancel.disabled = false;
      }
    }, "cancel-order");
    card.append(cancel);
  }
  return card;
}

function favoriteCard(product) {
  const card = make("article", "product-card");
  const details = make("div", "product-content");
  const name = make("a", "favorite-product-link", product.name);
  const shop = `/shop/${encodeURIComponent(product.shop_slug)}`;
  name.href = `${shop}?product=${product.id}#catalog`;
  const remove = button("Bỏ yêu thích", async () => {
    remove.disabled = true;
    try {
      await api(`/api/shops/${encodeURIComponent(product.shop_slug)}/products/${product.id}/favorite`, { method: "DELETE" });
      if (view === "favorites") await loadView();
    } catch (error) {
      showError(error);
    } finally {
      remove.disabled = false;
    }
  });
  details.append(make("p", "product-brand", product.shop_name), name, make("strong", "price", money(product.price)), remove);
  card.append(productPicture(product), details);
  return card;
}

async function loadView() {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  const orders = view === "orders";
  $("#customer-title").textContent = orders ? "Đơn hàng của tôi" : "Sản phẩm yêu thích";
  $("#customer-browse").hidden = true;
  pagination.hidden = true;
  content.replaceChildren();
  content.className = orders ? "customer-orders" : "product-grid";
  notice(status, "Đang tải…");

  try {
    const data = await api(`/api/account/${view}?page=${page}`, { signal: request.signal });
    if (activeRequest !== request) return;
    const entries = orders ? data.orders : data.products;
    if (!entries.length && page > 1 && data.total) {
      page = Math.ceil(data.total / data.pageSize);
      await loadView();
      return;
    }
    content.replaceChildren(...entries.map(orders ? orderCard : favoriteCard));
    notice(status, entries.length ? "" : orders ? "Bạn chưa có đơn hàng trong tài khoản này." : "Chưa có sản phẩm yêu thích.");
    $("#customer-browse").hidden = entries.length > 0;
    pages(pagination, page, data.total, data.pageSize);
    if (pendingAnchor && orders) document.getElementById(pendingAnchor)?.scrollIntoView({ block: "center" });
    pendingAnchor = "";
  } catch (error) {
    if (!request.signal.aborted) showError(error);
  }
}

function selectView(name) {
  view = name;
  page = 1;
  for (const control of controls) control.setAttribute("aria-pressed", String(control.dataset.view === view));
  loadView();
}

for (const control of controls) control.addEventListener("click", () => {
  history.replaceState(null, "", siteLink(control.dataset.view === "favorites" ? "/account?tab=favorites" : "/account"));
  selectView(control.dataset.view);
});
pagination.addEventListener("click", ({ target }) => {
  if (!target.dataset.page) return;
  page += Number(target.dataset.page);
  loadView();
});
$("#customer-refresh").addEventListener("click", loadView);
$("#customer-logout").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
    location.assign(siteHome());
  } catch (error) {
    showError(error);
  }
});

api("/api/me").then(({ user }) => {
  $("#customer-identity").textContent = user.name ? `${user.name} · ${user.email}` : user.email;
  $(".customer-nav").hidden = false;
  $("#customer-logout").hidden = false;
  $("#customer-refresh").hidden = false;
  selectView(view);
}).catch(showError);
