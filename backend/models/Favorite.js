async function exists(db, userId, productId) {
  const [rows] = await db.execute("SELECT 1 FROM customer_favorites WHERE user_id = ? AND product_id = ?", [userId, productId]);
  return rows.length > 0;
}

async function save(db, userId, productId) {
  await db.execute(`
    INSERT INTO customer_favorites (user_id, product_id) VALUES (?, ?)
    ON DUPLICATE KEY UPDATE product_id = customer_favorites.product_id
  `, [userId, productId]);
}

async function remove(db, userId, productId) {
  await db.execute("DELETE FROM customer_favorites WHERE user_id = ? AND product_id = ?", [userId, productId]);
}

async function list(db, userId, page) {
  const pageSize = 24;
  const source = "FROM customer_favorites f JOIN products p ON p.id = f.product_id AND p.active = TRUE";
  const [products] = await db.execute(`
    SELECT p.id, p.name, p.brand, p.price, p.compare_at_price, p.stock, p.specifications, p.cpu, p.gpu, p.ram_gb, p.storage_gb, p.image_url, s.slug AS shop_slug, s.name AS shop_name
    ${source} JOIN shops s ON s.id = p.shop_id
    WHERE f.user_id = ? ORDER BY f.saved_at DESC, p.id DESC LIMIT ? OFFSET ?
  `, [userId, String(pageSize), String((page - 1) * pageSize)]);
  const [[{ total }]] = await db.execute(`SELECT COUNT(*) AS total ${source} WHERE f.user_id = ?`, [userId]);
  return { products, total, page, pageSize };
}

module.exports = { exists, save, remove, list };
