import { $, api, button, formData, make, money, notice, pages, productPicture } from "./ui.mjs";
import { createComparison } from "./compare.mjs";
import { getSiteShop, siteLink } from "./site-shell.mjs";

const slug = location.pathname.split("/")[2];
const shopApi = `/api/shops/${encodeURIComponent(slug ?? "")}`;
const storageKey = `white-label-shop:cart:${slug}`;
const filters = $("#catalog-filters");
const list = $("#product-list");
const pagination = $("#catalog-pages");
const cart = $("#cart-dialog");
const checkout = $("#checkout");
const cartStatus = $("#cart-status");
const details = new URLSearchParams(location.search);
const favoriteChanges = new Map();
const favoritePending = new Set();
const comparison = slug ? createComparison(slug, shopApi, detail, showCartFeedback) : null;
let page = 1;
let catalogRequest;
let detailRequest;
let searchTimer;
let feedbackTimer;
let basket = readBasket();
let checkingOut = false;
let refreshingCart = false;
let viewer;
let deliveryOpen = false;
let receipt;

function readBasket() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && Array.isArray(saved.items)) return saved;
  } catch {
    // Keep the cart in memory when browser storage is unavailable.
  }
  return { key: null, items: [] };
}

function saveBasket() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(basket));
  } catch {
    // The cart remains usable for the current page.
  }
  $("#cart-count").textContent = basket.items.reduce((sum, item) => sum + item.quantity, 0);
}

function loginLink(params = {}) {
  if (!slug) return "/login?next=account";
  const query = new URLSearchParams(params);
  if (details.has("preview")) query.set("preview", "1");
  const suffix = query.size ? `?${query}` : "";
  return siteLink(`/login?next=${encodeURIComponent(`${location.pathname}${suffix}`)}`);
}

function renderFavorite(control, product) {
  const saved = favoriteChanges.get(product.id) ?? Boolean(product.favorite);
  control.textContent = saved ? "♥" : "♡";
  control.setAttribute("aria-pressed", String(saved));
  control.setAttribute("aria-label", `${saved ? "Bỏ yêu thích" : "Lưu yêu thích"} ${product.name}`);
  control.disabled = favoritePending.has(product.id);
}

function favoriteButton(product) {
  const favorite = button("", async () => {
    if (!viewer) return location.assign(loginLink({ product: product.id }));
    if (favoritePending.has(product.id)) return;
    const save = !(favoriteChanges.get(product.id) ?? Boolean(product.favorite));
    const update = () => {
      for (const control of document.querySelectorAll(`[data-favorite-id='${product.id}']`)) renderFavorite(control, product);
    };
    favoritePending.add(product.id);
    update();
    try {
      await api(`${shopApi}/products/${product.id}/favorite`, { method: save ? "PUT" : "DELETE" });
      favoriteChanges.set(product.id, save);
      const message = save ? "Đã lưu vào yêu thích." : "Đã bỏ khỏi yêu thích.";
      if ($("#product-dialog").open) notice($("#detail-status"), message);
      else showCartFeedback(message);
    } catch (error) {
      if (error.status === 401) return location.assign(loginLink({ product: product.id }));
      if ($("#product-dialog").open) notice($("#detail-status"), error.message, true);
      else showCartFeedback(error.message, true);
    } finally {
      favoritePending.delete(product.id);
      update();
    }
  }, "favorite-button");
  favorite.dataset.favoriteId = product.id;
  renderFavorite(favorite, product);
  return favorite;
}

function card(product) {
  const article = make("article", "product-card");
  const media = make("div", "card-media");
  const content = make("div", "product-content");
  const heading = make("h3");
  heading.append(button(product.name, () => detail(product.id), "text-button"));
  const price = make("div", "section-heading");
  price.append(make("strong", "price", money(product.price)), make("small", product.stock ? "stock-available" : "muted", product.stock ? "Còn hàng" : "Hết hàng"));
  const add = button("Thêm vào giỏ", () => addToCart(product), "primary");
  add.disabled = !product.stock;
  const art = button("", () => detail(product.id), "product-photo-button");
  art.setAttribute("aria-label", `Xem ${product.name}`);
  art.append(productPicture(product));
  media.append(art, favoriteButton(product));
  const actions = make("div", "product-actions");
  actions.append(add, comparison.control(product));
  content.append(make("p", "product-brand", product.brand), heading);
  if (product.specifications) content.append(make("p", "product-specs muted", product.specifications));
  content.append(price, actions);
  article.append(media, content);
  return article;
}

async function detail(id) {
  const dialog = $("#product-dialog");
  const container = $("#detail-content");
  detailRequest?.abort();
  const request = new AbortController();
  detailRequest = request;
  $("#detail-title").textContent = "Chi tiết laptop";
  notice($("#detail-status"));
  container.replaceChildren(make("p", "muted", "Đang tải…"));
  if (!dialog.open) dialog.showModal();
  try {
    const { product } = await api(`${shopApi}/products/${id}`, { signal: request.signal });
    if (detailRequest !== request || !dialog.open) return;
    $("#detail-title").textContent = product.name;
    const add = button("Thêm vào giỏ", () => {
      if (addToCart(product)) dialog.close();
    }, "primary");
    add.disabled = !product.stock;
    const information = make("div", "stack detail-info");
    information.append(make("p", "product-brand", product.brand), make("strong", "price", money(product.price)));
    if (product.description) information.append(make("p", "description", product.description));
    if (product.specifications) information.append(make("h3", "", "Thông số"), make("p", "description muted", product.specifications));
    const actions = make("div", "toolbar detail-actions");
    actions.append(add, comparison.control(product), favoriteButton(product));
    information.append(actions);
    container.replaceChildren(productPicture(product, true), information);
  } catch (error) {
    if (request.signal.aborted) return;
    container.replaceChildren(make("p", "error", error.message));
  }
}

async function loadProducts() {
  catalogRequest?.abort();
  const request = new AbortController();
  catalogRequest = request;
  const status = $("#catalog-status");
  if (!list.childElementCount) notice(status, "Đang tải sản phẩm…");
  list.setAttribute("aria-busy", "true");
  const { budget, ...searchOptions } = formData(filters);
  const query = new URLSearchParams({ ...searchOptions, page });
  if (budget === "under-20") query.set("max_price", "19999999");
  if (budget === "20-30") {
    query.set("min_price", "20000000");
    query.set("max_price", "30000000");
  }
  if (budget === "over-30") query.set("min_price", "30000001");

  try {
    const data = await api(`${shopApi}/products?${query}`, { signal: request.signal });
    if (catalogRequest !== request) return;
    const brand = filters.elements.brand;
    const selected = brand.value;
    brand.replaceChildren(new Option("Tất cả", ""), ...data.brands.map((label) => new Option(label, label)));
    brand.value = data.brands.includes(selected) ? selected : "";
    $("#product-count").textContent = `${data.total} sản phẩm`;
    list.replaceChildren(...data.products.map(card));
    notice(status, data.products.length ? "" : "Không tìm thấy laptop phù hợp. Hãy đổi từ khóa hoặc đặt lại bộ lọc.");
    pages(pagination, page, data.total, data.pageSize);
  } catch (error) {
    if (request.signal.aborted) return;
    list.replaceChildren();
    notice(status, error.message, true);
  } finally {
    if (catalogRequest === request) list.setAttribute("aria-busy", "false");
  }
}

function basketTotal() {
  return basket.items.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0);
}

function updateBasket() {
  basket.key = null;
  saveBasket();
  if (cart.open) renderCart();
}

function showCartFeedback(message, error = false) {
  const feedback = $("#cart-feedback");
  clearTimeout(feedbackTimer);
  feedback.hidden = false;
  notice(feedback, message, error);
  feedbackTimer = setTimeout(() => { feedback.hidden = true; }, 3200);
}

function addToCart(product) {
  if (checkingOut || refreshingCart) return false;
  const item = basket.items.find((entry) => entry.product.id === product.id);
  const quantity = (item?.quantity ?? 0) + 1;
  if (quantity > Math.min(product.stock, 99) || (!item && basket.items.length >= 50)) {
    const message = "Đã đạt giới hạn số lượng cho giỏ hàng hoặc sản phẩm này.";
    if ($("#product-dialog").open) notice($("#detail-status"), message, true);
    else showCartFeedback(message, true);
    return false;
  }
  if (item) {
    item.quantity = quantity;
    item.product = product;
  } else {
    basket.items.push({ product, quantity });
  }
  updateBasket();
  showCartFeedback(`Đã thêm ${product.name} vào giỏ.`);
  return true;
}

function renderCart() {
  const items = $("#cart-items");
  items.replaceChildren();
  items.hidden = deliveryOpen || Boolean(receipt);
  let invalidQuantity = false;
  for (const item of basket.items) {
    const { product, quantity } = item;
    const row = make("div", "cart-line");
    const description = make("div", "stack compact");
    const invalid = quantity > product.stock;
    invalidQuantity ||= invalid;
    description.append(make("strong", "", product.name), make("span", "muted", money(product.price)));
    if (invalid && !refreshingCart) description.append(make("small", "error", `Còn ${product.stock} sản phẩm có thể mua.`));
    const label = make("label", "quantity", "Số lượng");
    const input = make("input");
    input.type = "number";
    input.min = "1";
    input.max = String(Math.max(1, Math.min(product.stock, 99)));
    input.value = quantity;
    input.disabled = checkingOut || refreshingCart || !product.stock;
    input.addEventListener("change", () => {
      item.quantity = Math.max(1, Math.min(Math.trunc(Number(input.value)) || 1, Number(input.max)));
      updateBasket();
    });
    label.append(input);
    const remove = button("Bỏ", () => {
      basket.items = basket.items.filter((entry) => entry !== item);
      updateBasket();
    });
    remove.disabled = checkingOut || refreshingCart;
    row.append(description, label, remove);
    items.append(row);
  }

  const empty = !basket.items.length;
  if (empty) items.append(make("p", "muted", "Giỏ hàng đang trống."));
  const total = $("#cart-total");
  total.hidden = empty;
  total.textContent = `Tổng tiền ${money(basketTotal())}`;
  $("#cart-title").textContent = receipt ? "Đặt hàng thành công" : deliveryOpen && !empty ? "Thanh toán" : "Giỏ hàng";
  const next = $("#cart-next");
  next.hidden = empty || deliveryOpen;
  const disabled = invalidQuantity || checkingOut || refreshingCart;
  next.disabled = disabled;
  checkout.hidden = empty || !deliveryOpen;
  $("button[type='submit']", checkout).disabled = disabled;
  $("#cart-back").disabled = checkingOut;
  const receiptLink = $("#cart-receipt");
  receiptLink.hidden = !receipt || !viewer;
  if (receipt) receiptLink.href = siteLink(`/account#order-${receipt.id}`);
}

async function refreshCart() {
  refreshingCart = true;
  renderCart();
  const refreshes = basket.items.map(async (item) => {
    try {
      const { product } = await api(`${shopApi}/products/${item.product.id}`);
      item.product = product;
    } catch (error) {
      if (error.status === 404) item.product.stock = 0;
      else throw error;
    }
  });
  const results = await Promise.allSettled(refreshes);
  refreshingCart = false;
  saveBasket();
  renderCart();
  if (results.some(({ status }) => status === "rejected")) {
    notice(cartStatus, "Chưa thể làm mới toàn bộ giỏ hàng. Máy chủ sẽ kiểm tra giá và tồn kho khi đặt.", true);
  }
}

function checkoutKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

checkout.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (checkingOut || refreshingCart || !basket.items.length) return;
  checkingOut = true;
  try {
    basket.key ??= checkoutKey();
    saveBasket();
    notice(cartStatus, "Đang gửi đơn hàng…");
    renderCart();
    const body = {
      ...formData(checkout),
      checkout_key: basket.key,
      expected_total: basketTotal(),
      account_checkout: Boolean(viewer),
      items: basket.items.map(({ product, quantity }) => ({ product_id: product.id, quantity }))
    };
    const { order } = await api(`${shopApi}/orders`, { method: "POST", body });
    receipt = order;
    deliveryOpen = false;
    basket = { key: null, items: [] };
    saveBasket();
    checkout.reset();
    const message = `Đã đặt đơn #${order.id} với tổng tiền ${money(order.total_price)}.`;
    notice(cartStatus, message);
    if (!cart.open) notice($("#page-status"), message);
    loadProducts();
  } catch (error) {
    notice(cartStatus, error.message, true);
    if (error.status === 409) await refreshCart();
    if (error.status === 401) $("#checkout-account-note").hidden = false;
  } finally {
    checkingOut = false;
    renderCart();
  }
});

function applyFilters() {
  clearTimeout(searchTimer);
  page = 1;
  loadProducts();
}

filters.addEventListener("submit", (event) => {
  event.preventDefault();
  applyFilters();
});
filters.elements.q.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(applyFilters, 220);
});
filters.addEventListener("change", (event) => {
  if (event.target.tagName === "SELECT" || event.target.name === "budget") applyFilters();
});
filters.addEventListener("reset", () => setTimeout(applyFilters, 0));
$("#product-dialog").addEventListener("close", () => detailRequest?.abort());
pagination.addEventListener("click", (event) => {
  if (!event.target.dataset.page) return;
  page += Number(event.target.dataset.page);
  loadProducts();
});
function openCart() {
  $("#cart-feedback").hidden = true;
  if (!checkingOut && !refreshingCart) {
    receipt = null;
    deliveryOpen = false;
    notice(cartStatus);
  }
  cart.showModal();
  if (checkingOut || refreshingCart) renderCart();
  else refreshCart();
}

function prefillCheckout() {
  if (!viewer) return;
  if (!checkout.elements.customer_name.value) checkout.elements.customer_name.value = viewer.name ?? "";
  if (!checkout.elements.customer_email.value) checkout.elements.customer_email.value = viewer.email;
}

$("#open-cart").addEventListener("click", openCart);
$("#cart-next").addEventListener("click", () => {
  deliveryOpen = true;
  prefillCheckout();
  renderCart();
  checkout.elements.customer_name.focus();
});
$("#cart-back").addEventListener("click", () => {
  deliveryOpen = false;
  renderCart();
  $("#cart-next").focus();
});

async function loadViewer() {
  const link = $("#store-account");
  link.href = loginLink();
  link.textContent = "Đăng nhập";
  $("#checkout-login").href = loginLink({ cart: "1" });
  try {
    ({ user: viewer } = await api("/api/me"));
    link.href = siteLink("/account");
    link.textContent = "Tài khoản";
    $("#checkout-account-note").hidden = true;
    prefillCheckout();
  } catch {
    // Guests can still browse and place an order.
  }
}

async function loadDirectory() {
  const { shops } = await api("/api/shops");
  const container = $("#shop-list");
  for (const shop of shops) {
    const link = make("a", "panel shop-card");
    link.href = `/shop/${encodeURIComponent(shop.slug)}`;
    const mark = make("span", "brand-mark", shop.name.slice(0, 1).toUpperCase());
    mark.style.setProperty("--brand", shop.accent);
    mark.setAttribute("aria-hidden", "true");
    link.append(mark, make("h2", "", shop.name));
    if (shop.description) link.append(make("p", "muted", shop.description));
    container.append(link);
  }
  container.hidden = false;
  $("#empty-shop-action").hidden = shops.length > 0;
  notice($("#page-status"), shops.length ? "" : "Chưa có cửa hàng. Hãy tạo cửa hàng đầu tiên để đăng laptop.");
}

async function loadShop() {
  const [shop] = await Promise.all([getSiteShop(), loadViewer()]);
  if (!shop) throw new Error("Không tìm thấy cửa hàng.");
  const description = $("#shop-description");
  document.title = `${shop.name} · Cửa hàng laptop`;
  $("#directory-heading").hidden = true;
  $("#shop-hero").hidden = false;
  $("#shop-hero-name").textContent = shop.name;
  description.textContent = shop.description;
  description.hidden = !shop.description;
  $("#catalog").hidden = false;
  $("#catalog-link").hidden = false;
  $("#open-cart").hidden = false;
  notice($("#page-status"));
  saveBasket();
  await loadProducts();
  const product = Number(details.get("product"));
  if (details.has("cart")) openCart();
  else if (Number.isSafeInteger(product) && product > 0) detail(product);
}

(slug ? loadShop() : Promise.all([loadDirectory(), loadViewer()])).catch((error) => notice($("#page-status"), error.message, true));
