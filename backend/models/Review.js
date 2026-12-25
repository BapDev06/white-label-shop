async function list(db, shopId, productId, page) {
  const pageSize = 10;
  const [reviews] = await db.execute(`
    SELECT r.id, r.rating, r.comment, r.created_at, u.name AS author
    FROM reviews r JOIN users u ON u.id = r.user_id
    WHERE r.shop_id = ? AND r.product_id = ? ORDER BY r.id DESC LIMIT ? OFFSET ?
  `, [shopId, productId, String(pageSize), String((page - 1) * pageSize)]);
  const [counts] = await db.execute("SELECT rating, COUNT(*) AS count FROM reviews WHERE shop_id = ? AND product_id = ? GROUP BY rating", [shopId, productId]);
  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const { rating, count } of counts) distribution[rating] = count;
  const total = counts.reduce((sum, { count }) => sum + count, 0);
  return { reviews, distribution, total, page, pageSize };
}

async function findOwn(db, userId, productId) {
  const [[review]] = await db.execute("SELECT id, rating, comment FROM reviews WHERE user_id = ? AND product_id = ?", [userId, productId]);
  return review ?? null;
}

async function hasPurchased(db, userId, shopId, productId) {
  const [rows] = await db.execute(`
    SELECT 1 FROM order_items i JOIN orders o ON o.shop_id = i.shop_id AND o.id = i.order_id
    WHERE i.shop_id = ? AND i.product_id = ? AND o.user_id = ? AND o.status = 'completed' LIMIT 1
  `, [shopId, productId, userId]);
  return rows.length > 0;
}

async function save(db, { shopId, productId, userId, rating, comment }) {
  await db.execute(`
    INSERT INTO reviews (shop_id, product_id, user_id, rating, comment) VALUES (?, ?, ?, ?, ?) AS new
    ON DUPLICATE KEY UPDATE rating = new.rating, comment = new.comment
  `, [shopId, productId, userId, rating, comment]);
}

module.exports = { list, findOwn, hasPurchased, save };
