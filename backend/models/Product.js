const fields = "id, name, brand, price, stock, description, specifications, image_url, active, version";
const orderBy = new Map([
  ["newest", "id DESC"],
  ["price-asc", "price ASC, id DESC"],
  ["price-desc", "price DESC, id DESC"],
  ["name", "name ASC, id DESC"]
]);

async function list(db, shopId, { q, brand, sort, minPrice, maxPrice, page, includeInactive = false }) {
  const limit = 24;
  const where = ["shop_id = ?"];
  const parameters = [shopId];
  if (!includeInactive) where.push("active = TRUE");
  if (q) {
    const match = `%${q.replace(/[!%_]/g, "!$&")}%`;
    where.push("(name LIKE ? ESCAPE '!' OR brand LIKE ? ESCAPE '!')");
    parameters.push(match, match);
  }
  if (brand) {
    where.push("brand = ?");
    parameters.push(brand);
  }
  if (minPrice != null) {
    where.push("price >= ?");
    parameters.push(minPrice);
  }
  if (maxPrice != null) {
    where.push("price <= ?");
    parameters.push(maxPrice);
  }

  const conditions = where.join(" AND ");
  const ordering = orderBy.get(sort) ?? orderBy.get("newest");
  const [products] = await db.execute(`SELECT ${fields} FROM products WHERE ${conditions} ORDER BY ${ordering} LIMIT ? OFFSET ?`, [...parameters, String(limit), String((page - 1) * limit)]);
  const [[{ total }]] = await db.execute(`SELECT COUNT(*) AS total FROM products WHERE ${conditions}`, parameters);
  return { products, total, page, pageSize: limit };
}

async function brands(db, shopId) {
  const [rows] = await db.execute("SELECT DISTINCT brand FROM products WHERE shop_id = ? AND active = TRUE ORDER BY brand", [shopId]);
  return rows.map(({ brand }) => brand);
}

async function find(db, shopId, productId, includeInactive = false) {
  const [[product]] = await db.execute(`SELECT ${fields} FROM products WHERE shop_id = ? AND id = ? AND (active = TRUE OR ? = TRUE)`, [shopId, productId, includeInactive]);
  return product;
}

async function create(db, shopId, { name, brand, price, stock, description, specifications, imageUrl }) {
  const [result] = await db.execute(`
    INSERT INTO products (shop_id, name, brand, price, stock, description, specifications, image_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [shopId, name, brand, price, stock, description, specifications, imageUrl]);
  return find(db, shopId, result.insertId);
}

async function update(db, shopId, productId, { name, brand, price, stock, description, specifications, imageUrl, version }) {
  const [result] = await db.execute(`
    UPDATE products SET name = ?, brand = ?, price = ?, stock = ?, description = ?, specifications = ?, image_url = ?, version = version + 1
    WHERE shop_id = ? AND id = ? AND version = ? AND active = TRUE
  `, [name, brand, price, stock, description, specifications, imageUrl, shopId, productId, version]);
  return result.affectedRows > 0;
}

async function deactivate(db, shopId, productId) {
  const [result] = await db.execute("UPDATE products SET active = FALSE, version = version + 1 WHERE shop_id = ? AND id = ? AND active = TRUE", [shopId, productId]);
  return result.affectedRows > 0;
}

module.exports = { list, brands, find, create, update, deactivate };
