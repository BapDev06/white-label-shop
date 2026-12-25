import { $, api, button, make, money, notice, productPicture } from "./ui.mjs";

export function createComparison(slug, shopApi, showDetail, feedback) {
  const key = `white-label-shop:compare:${slug}`;
  const tray = $("#compare-tray");
  const open = $("#compare-open");
  const dialog = $("#compare-dialog");
  const status = $("#compare-status");
  const content = $("#compare-content");
  let selected = [];
  let activeRequest;

  try {
    const values = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(values)) selected = [...new Set(values.filter((id) => Number.isSafeInteger(id) && id > 0))].slice(0, 3);
  } catch {
    // The current tab can still compare products when storage is unavailable.
  }

  function update() {
    tray.hidden = !selected.length;
    $("#compare-count").textContent = `${selected.length}/3 laptop`;
    open.disabled = selected.length < 2;
    for (const control of document.querySelectorAll("[data-compare-id]")) {
      const checked = selected.includes(Number(control.dataset.compareId));
      control.setAttribute("aria-pressed", String(checked));
      control.textContent = checked ? "Đã chọn" : "So sánh";
    }
  }

  function save() {
    try { localStorage.setItem(key, JSON.stringify(selected)); } catch { /* Compare still works in this tab. */ }
    update();
  }

  function control(product) {
    const choice = button("So sánh", () => {
      if (selected.includes(product.id)) selected = selected.filter((id) => id !== product.id);
      else if (selected.length < 3) selected = [...selected, product.id];
      else return feedback("Bạn có thể so sánh tối đa 3 laptop.", true);
      save();
    }, "compare-choice");
    choice.dataset.compareId = product.id;
    choice.setAttribute("aria-pressed", String(selected.includes(product.id)));
    if (selected.includes(product.id)) choice.textContent = "Đã chọn";
    return choice;
  }

  function comparisonTable(products) {
    const table = make("table", "compare-table");
    const headings = table.createTHead().insertRow();
    const label = make("th", "", "Laptop");
    label.scope = "col";
    headings.append(label);
    for (const product of products) {
      const heading = make("th");
      heading.scope = "col";
      heading.append(productPicture(product, true), button(product.name, () => {
        dialog.close();
        showDetail(product.id);
      }, "text-button"));
      headings.append(heading);
    }
    const body = table.createTBody();
    const fields = [
      ["Giá", (product) => money(product.price)],
      ["Thương hiệu", (product) => product.brand],
      ["Cấu hình", (product) => product.specifications || "Chưa có thông số"],
      ["Tình trạng", (product) => product.stock ? "Còn hàng" : "Hết hàng"]
    ];
    for (const [name, value] of fields) {
      const row = body.insertRow();
      const field = make("th", "", name);
      field.scope = "row";
      row.append(field, ...products.map((product) => make("td", "description", value(product))));
    }
    return table;
  }

  open.addEventListener("click", async () => {
    const request = new AbortController();
    activeRequest = request;
    const ids = [...selected];
    content.replaceChildren();
    notice(status, "Đang tải thông số…");
    dialog.showModal();
    const results = await Promise.allSettled(ids.map((id) => api(`${shopApi}/products/${id}`, { signal: request.signal })));
    if (request.signal.aborted || activeRequest !== request) return;
    const unavailable = ids.filter((_, index) => results[index].reason?.status === 404);
    if (unavailable.length) {
      selected = selected.filter((id) => !unavailable.includes(id));
      save();
    }
    const products = results.flatMap((result) => result.status === "fulfilled" ? [result.value.product] : []);
    if (products.length < 2) {
      notice(status, "Cần ít nhất 2 laptop còn hiển thị để so sánh.", true);
      return;
    }
    notice(status, products.length < ids.length ? "Một số sản phẩm chưa tải được." : "");
    content.append(comparisonTable(products));
  });
  $("#compare-clear").addEventListener("click", () => {
    selected = [];
    save();
  });
  dialog.addEventListener("close", () => activeRequest?.abort());
  update();
  return { control };
}
