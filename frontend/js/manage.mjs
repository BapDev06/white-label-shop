import { $, api, button, formData, make, money, notice, orderDate, orderStatuses as statuses, pages } from "./ui.mjs";

const picker = $("#owned-shops");
const status = $("#manage-status");
const createShop = $("#create-shop");
const productForm = $("#product-form");
const brandingForm = $("#branding-form");
const productPages = $("#product-pages");
const orderPages = $("#order-pages");
const panels = document.querySelectorAll("[data-panel]");
const statusOptions = { pending: ["processing", "cancelled"], processing: ["shipping", "cancelled"], shipping: ["completed"], completed: [], cancelled: [] };
let shops = [];
let activeShop;
let tab = "products";
let productPage = 1;
let orderPage = 1;
let orderFilter = "";
let orderRequest;
let editing;

function shopApi(shop = activeShop) {
  return `/api/shops/${encodeURIComponent(shop.slug)}`;
}

function showError(message, error) {
  if (error.status === 401) location.replace("/login?next=manage");
  else notice(message, error.message, true);
}

function setFields(form, values) {
  form.reset();
  for (const field of form.elements) {
    if (field.name && Object.hasOwn(values, field.name)) field.value = values[field.name] ?? "";
  }
}

function editProduct(product) {
  editing = product;
  setFields(productForm, product ?? {});
  $("#product-form-title").textContent = product ? `Sửa ${product.name}` : "Laptop mới";
  notice($("#product-form-status"));
  productForm.hidden = false;
  productForm.elements.name.focus();
}

function productRow(product, targetShop) {
  const row = make("div", "manager-row");
  const data = make("div", "stack compact");
  data.append(make("strong", "", product.name), make("small", "muted", `${product.brand} · ${money(product.price)} · Tồn ${product.stock}${product.active ? "" : " · Đã ẩn"}`));
  row.append(data);
  if (product.active) {
    const actions = make("div", "toolbar");
    const hide = button("Ẩn", async () => {
      if (!confirm(`Ẩn ${product.name} khỏi danh mục?`)) return;
      hide.disabled = true;
      try {
        await api(`${shopApi(targetShop)}/products/${product.id}`, { method: "DELETE" });
        if (targetShop !== activeShop) return;
        if (editing?.id === product.id) productForm.hidden = true;
        await loadProducts();
      } catch (error) {
        if (targetShop === activeShop) showError($("#products-status"), error);
      } finally {
        hide.disabled = false;
      }
    });
    actions.append(button("Sửa", () => editProduct(product)), hide);
    row.append(actions);
  }
  return row;
}

async function loadProducts() {
  const shop = activeShop;
  const page = productPage;
  const message = $("#products-status");
  const list = $("#manage-products");
  list.replaceChildren();
  notice(message, "Đang tải sản phẩm…");
  try {
    const data = await api(`${shopApi(shop)}/products?include=inactive&page=${page}`);
    if (shop !== activeShop || page !== productPage) return;
    list.replaceChildren(...data.products.map((product) => productRow(product, shop)));
    notice(message, data.products.length ? "" : "Cửa hàng chưa có laptop.");
    pages(productPages, page, data.total, data.pageSize);
  } catch (error) {
    if (shop === activeShop) showError(message, error);
  }
}

function orderCard(order, targetShop) {
  const card = make("article", "order-card stack compact");
  const header = make("div", "section-heading");
  const badge = make("span", "badge", statuses[order.status]);
  badge.dataset.status = order.status;
  header.append(make("h3", "", `Đơn #${order.id}`), badge);
  const contact = make("div", "stack compact");
  contact.append(make("p", "", order.customer_name), make("p", "muted", `${order.customer_phone} · ${order.customer_email}`), make("p", "description", order.shipping_address));
  const items = make("ul", "order-items");
  for (const item of order.items) items.append(make("li", "", `${item.quantity} × ${item.product_name} · ${money(item.unit_price)}`));
  const total = make("div", "section-heading");
  total.append(make("strong", "price", money(order.total_price)), make("small", "muted", orderDate(order.created_at)));
  card.append(header, contact, items, total);

  const actions = make("div", "toolbar");
  for (const next of statusOptions[order.status]) {
    const label = next === "cancelled" ? "Hủy đơn" : `Chuyển sang ${statuses[next].toLowerCase()}`;
    actions.append(button(label, async () => {
      if (next === "cancelled" && !confirm(`Hủy đơn #${order.id}? Số lượng sẽ được trả về tồn kho.`)) return;
      for (const control of actions.children) control.disabled = true;
      try {
        await api(`${shopApi(targetShop)}/orders/${order.id}`, { method: "PATCH", body: { status: next } });
        if (targetShop === activeShop) await loadOrders();
      } catch (error) {
        if (targetShop === activeShop) showError($("#orders-status"), error);
      } finally {
        for (const control of actions.children) control.disabled = false;
      }
    }));
  }
  if (actions.childElementCount) card.append(actions);
  return card;
}

async function loadOrders() {
  orderRequest?.abort();
  const request = new AbortController();
  orderRequest = request;
  const shop = activeShop;
  const page = orderPage;
  const message = $("#orders-status");
  const list = $("#manage-orders");
  const count = $("#order-count");
  count.hidden = true;
  list.replaceChildren();
  notice(message, "Đang tải đơn hàng…");
  try {
    const query = new URLSearchParams({ page, status: orderFilter });
    const data = await api(`${shopApi(shop)}/orders?${query}`, { signal: request.signal });
    if (shop !== activeShop || orderRequest !== request) return;
    if (!data.orders.length && page > 1 && data.total) {
      orderPage = Math.ceil(data.total / data.pageSize);
      await loadOrders();
      return;
    }
    list.replaceChildren(...data.orders.map((order) => orderCard(order, shop)));
    notice(message, data.orders.length ? "" : orderFilter ? "Không có đơn ở trạng thái này." : "Cửa hàng chưa có đơn hàng.");
    count.textContent = data.total;
    count.hidden = false;
    pages(orderPages, page, data.total, data.pageSize);
  } catch (error) {
    if (shop === activeShop && !request.signal.aborted) showError(message, error);
  }
}

function showTab(name) {
  tab = name;
  for (const control of panels) {
    const selected = control.dataset.panel === tab;
    control.setAttribute("aria-pressed", String(selected));
    $(`#${control.dataset.panel}-panel`).hidden = !selected;
  }
  if (tab === "products") loadProducts();
  if (tab === "orders") loadOrders();
}

function selectShop(slug) {
  activeShop = shops.find((shop) => shop.slug === slug);
  $("#workspace").hidden = !activeShop;
  notice(status, activeShop ? "" : "Tạo cửa hàng đầu tiên để đăng sản phẩm.");
  if (!activeShop) return;

  picker.value = activeShop.slug;
  $("#view-shop").href = `/shop/${encodeURIComponent(activeShop.slug)}`;
  setFields(brandingForm, { ...activeShop, ...activeShop.public_details });
  notice($("#branding-status"));
  productForm.hidden = true;
  productPage = 1;
  orderPage = 1;
  showTab(tab);
}

function populatePicker() {
  picker.replaceChildren(...shops.map((shop) => new Option(shop.name, shop.slug)));
}

function bindForm(form, message, submit) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const control = $("button[type='submit']", form);
    control.disabled = true;
    notice(message);
    try {
      await submit(formData(form));
    } catch (error) {
      showError(message, error);
    } finally {
      control.disabled = false;
    }
  });
}

bindForm($("#shop-form"), $("#shop-form-status"), async (body) => {
  const { shop } = await api("/api/shops", { method: "POST", body });
  shops.push(shop);
  populatePicker();
  selectShop(shop.slug);
  createShop.hidden = true;
  $("#shop-form").reset();
});

bindForm(productForm, $("#product-form-status"), async (body) => {
  const shop = activeShop;
  const path = `${shopApi(shop)}/products`;
  if (editing) await api(`${path}/${editing.id}`, { method: "PUT", body: { ...body, version: editing.version } });
  else await api(path, { method: "POST", body });
  if (shop !== activeShop) return;
  productForm.hidden = true;
  await loadProducts();
});

bindForm(brandingForm, $("#branding-status"), async ({ name, description, accent, logo_url, ...public_details }) => {
  const previous = activeShop;
  const { shop } = await api(shopApi(previous), { method: "PATCH", body: { name, description, accent, logo_url, public_details } });
  Object.assign(previous, shop);
  populatePicker();
  picker.value = activeShop.slug;
  if (previous === activeShop) notice($("#branding-status"), "Đã lưu giao diện.");
});

$("#new-shop").addEventListener("click", () => {
  createShop.hidden = false;
  $("#shop-form input").focus();
});
$("#cancel-shop").addEventListener("click", () => { createShop.hidden = true; });
$("#new-product").addEventListener("click", () => editProduct());
$("#cancel-product").addEventListener("click", () => { productForm.hidden = true; });
$("#refresh-orders").addEventListener("click", loadOrders);
$("#order-filters").addEventListener("click", ({ target }) => {
  if (target.dataset.orderStatus == null) return;
  orderFilter = target.dataset.orderStatus;
  orderPage = 1;
  for (const control of $("#order-filters").children) control.setAttribute("aria-pressed", String(control === target));
  loadOrders();
});
picker.addEventListener("change", () => selectShop(picker.value));
for (const control of panels) control.addEventListener("click", () => showTab(control.dataset.panel));
productPages.addEventListener("click", ({ target }) => {
  if (!target.dataset.page) return;
  productPage += Number(target.dataset.page);
  loadProducts();
});
orderPages.addEventListener("click", ({ target }) => {
  if (!target.dataset.page) return;
  orderPage += Number(target.dataset.page);
  loadOrders();
});
$("#logout").addEventListener("click", async () => {
  try {
    await api("/api/logout", { method: "POST" });
    location.assign("/login");
  } catch (error) {
    showError(status, error);
  }
});

async function load() {
  const { user } = await api("/api/me");
  $("#account-name").textContent = user.name || user.email;
  $("#account-name").hidden = false;
  $("#logout").hidden = false;
  ({ shops } = await api("/api/manage/shops"));
  $("#new-shop").hidden = false;
  populatePicker();
  selectShop(shops[0]?.slug);
}

load().catch((error) => showError(status, error));
