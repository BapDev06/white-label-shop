const columns = `p.id, p.name, p.brand, p.price, p.compare_at_price, p.stock, p.description, p.specifications,
  p.cpu, p.gpu, p.ram_gb, p.storage_gb, p.screen_inch, p.refresh_hz, p.weight_kg, p.battery_wh,
  p.image_url, p.images, p.active, p.version, p.created_at,
  r.rating, COALESCE(r.review_count, 0) AS review_count, COALESCE(s.sold, 0) AS sold`;

// Both derived tables take the shop id, so every query using this source starts with [shopId, shopId].
const source = `products p
  LEFT JOIN (SELECT product_id, ROUND(AVG(rating), 1) AS rating, COUNT(*) AS review_count
             FROM reviews WHERE shop_id = ? GROUP BY product_id) r ON r.product_id = p.id
  LEFT JOIN (SELECT i.product_id, SUM(i.quantity) AS sold
             FROM order_items i JOIN orders o ON o.shop_id = i.shop_id AND o.id = i.order_id
             WHERE i.shop_id = ? AND o.status <> 'cancelled' GROUP BY i.product_id) s ON s.product_id = p.id`;

const orderBy = new Map([
  ["newest", "p.id DESC"],
  ["popular", "sold DESC, p.id DESC"],
  ["rating", "r.rating DESC, review_count DESC, p.id DESC"],
  ["discount", "GREATEST(CAST(COALESCE(p.compare_at_price, p.price) AS SIGNED) - CAST(p.price AS SIGNED), 0) / p.price DESC, p.id DESC"],
  ["price-asc", "p.price ASC, p.id DESC"],
  ["price-desc", "p.price DESC, p.id DESC"],
  ["name", "p.name ASC, p.id DESC"]
]);

const screens = {
  small: "p.screen_inch < 14",
  medium: "p.screen_inch >= 14 AND p.screen_inch < 15",
  large: "p.screen_inch >= 15"
};

function conditions(shopId, filters) {
  const where = ["p.shop_id = ?"];
  const values = [shopId];
  const add = (sql, ...parameters) => {
    where.push(`(${sql})`);
    values.push(...parameters);
  };

  if (!filters.includeInactive) add("p.active = TRUE");
  if (filters.ids) add(`p.id IN (${filters.ids.map(() => "?").join(", ")})`, ...filters.ids);
  // Every word must appear somewhere, so "nexa 32" finds a Nexa laptop with 32 GB of RAM.
  for (const word of (filters.q ?? "").split(/\s+/).filter(Boolean).slice(0, 8)) {
    add("CONCAT_WS(' ', p.name, p.brand, p.specifications, p.cpu, p.gpu) LIKE ? ESCAPE '!'", `%${word.replace(/[!%_]/g, "!$&")}%`);
  }
  if (filters.brands?.length) add(`p.brand IN (${filters.brands.map(() => "?").join(", ")})`, ...filters.brands);
  if (filters.minPrice != null) add("p.price >= ?", filters.minPrice);
  if (filters.maxPrice != null) add("p.price <= ?", filters.maxPrice);
  if (filters.minRam != null) add("p.ram_gb >= ?", filters.minRam);
  if (filters.minStorage != null) add("p.storage_gb >= ?", filters.minStorage);
  if (filters.gpu === "dedicated") add("p.gpu <> ''");
  if (filters.gpu === "integrated") add("p.gpu = ''");
  if (screens[filters.screen]) add(screens[filters.screen]);
  if (filters.onSale) add("p.compare_at_price > p.price");
  if (filters.inStock) add("p.stock > 0");
  return [where.join(" AND "), values];
}

async function list(db, shopId, filters) {
  const limit = filters.limit ?? 24;
  const page = filters.page ?? 1;
  const [where, values] = conditions(shopId, filters);
  const ordering = orderBy.get(filters.sort) ?? orderBy.get("newest");
  const favorite = filters.viewer == null
    ? "FALSE"
    : "EXISTS (SELECT 1 FROM customer_favorites f WHERE f.user_id = ? AND f.product_id = p.id)";
  const viewer = filters.viewer == null ? [] : [filters.viewer];
  const [products] = await db.execute(
    `SELECT ${columns}, ${favorite} AS favorite FROM ${source} WHERE ${where} ORDER BY ${ordering} LIMIT ? OFFSET ?`,
    [...viewer, shopId, shopId, ...values, String(limit), String((page - 1) * limit)]
  );
  const [[{ total }]] = await db.execute(`SELECT COUNT(*) AS total FROM products p WHERE ${where}`, values);
  return { products, total, page, pageSize: limit };
}

async function brands(db, shopId) {
  const [rows] = await db.execute("SELECT DISTINCT brand FROM products WHERE shop_id = ? AND active = TRUE ORDER BY brand", [shopId]);
  return rows.map(({ brand }) => brand);
}

async function find(db, shopId, productId, includeInactive = false) {
  const [[product]] = await db.execute(
    `SELECT ${columns} FROM ${source} WHERE p.shop_id = ? AND p.id = ? AND (p.active = TRUE OR ? = TRUE)`,
    [shopId, shopId, shopId, productId, includeInactive]
  );
  return product;
}

/** Other laptops in the shop, closest in price first. */
async function related(db, shopId, product, limit = 4) {
  const [products] = await db.execute(
    `SELECT ${columns} FROM ${source} WHERE p.shop_id = ? AND p.active = TRUE AND p.id <> ?
     ORDER BY p.stock = 0, ABS(CAST(p.price AS SIGNED) - ?), p.id LIMIT ?`,
    [shopId, shopId, shopId, product.id, product.price, String(limit)]
  );
  return products;
}

const writable = [
  ["name", "name"], ["brand", "brand"], ["price", "price"], ["compare_at_price", "compareAtPrice"], ["stock", "stock"],
  ["description", "description"], ["specifications", "specifications"], ["cpu", "cpu"], ["gpu", "gpu"],
  ["ram_gb", "ramGb"], ["storage_gb", "storageGb"], ["screen_inch", "screenInch"], ["refresh_hz", "refreshHz"],
  ["weight_kg", "weightKg"], ["battery_wh", "batteryWh"], ["image_url", "imageUrl"], ["images", "images"]
];
const optionalText = new Set(["description", "specifications", "cpu", "gpu"]);

function writableValues(data) {
  return writable.map(([column, key]) => {
    if (column === "images") return data.images?.length ? JSON.stringify(data.images) : null;
    return data[key] ?? (optionalText.has(column) ? "" : null);
  });
}

async function create(db, shopId, data) {
  const [result] = await db.execute(
    `INSERT INTO products (shop_id, ${writable.map(([column]) => column).join(", ")}) VALUES (?, ${writable.map(() => "?").join(", ")})`,
    [shopId, ...writableValues(data)]
  );
  return find(db, shopId, result.insertId);
}

async function update(db, shopId, productId, data) {
  const [result] = await db.execute(
    `UPDATE products SET ${writable.map(([column]) => `${column} = ?`).join(", ")}, version = version + 1
     WHERE shop_id = ? AND id = ? AND version = ? AND active = TRUE`,
    [...writableValues(data), shopId, productId, data.version]
  );
  return result.affectedRows > 0;
}

async function setActive(db, shopId, productId, active) {
  const [result] = await db.execute("UPDATE products SET active = ?, version = version + 1 WHERE shop_id = ? AND id = ? AND active <> ?", [active, shopId, productId, active]);
  return result.affectedRows > 0;
}

module.exports = { list, brands, find, related, create, update, setActive };
