// Days are counted in Vietnam time. A numeric offset works without MySQL's time zone tables.
const localDay = (column) => `DATE_FORMAT(CONVERT_TZ(${column}, '+00:00', '+07:00'), '%Y-%m-%d')`;
const LOW_STOCK = 5;

function lastDays(count, now = Date.now()) {
  const today = now + 7 * 3600_000;
  return Array.from({ length: count }, (_, index) => new Date(today - (count - 1 - index) * 86_400_000).toISOString().slice(0, 10));
}

async function overview(db, shopId, days) {
  const calendar = lastDays(days * 2);
  const since = new Date(`${calendar[0]}T00:00:00+07:00`);
  const currentSince = new Date(`${calendar[days]}T00:00:00+07:00`);

  const [[daily], [statuses], [topProducts], [lowStock], [[unpaid]]] = await Promise.all([
    db.execute(`
      SELECT ${localDay("created_at")} AS day, SUM(total_price) AS revenue, COUNT(*) AS orders
      FROM orders WHERE shop_id = ? AND status <> 'cancelled' AND created_at >= ? GROUP BY day
    `, [shopId, since]),
    db.execute("SELECT status, COUNT(*) AS count FROM orders WHERE shop_id = ? AND created_at >= ? GROUP BY status", [shopId, currentSince]),
    db.execute(`
      SELECT p.id, p.name, p.image_url, SUM(i.quantity) AS sold, SUM(i.quantity * i.unit_price) AS revenue
      FROM order_items i
      JOIN orders o ON o.shop_id = i.shop_id AND o.id = i.order_id
      JOIN products p ON p.shop_id = i.shop_id AND p.id = i.product_id
      WHERE i.shop_id = ? AND o.status <> 'cancelled' AND o.created_at >= ?
      GROUP BY p.id, p.name, p.image_url ORDER BY sold DESC, revenue DESC LIMIT 5
    `, [shopId, currentSince]),
    db.execute("SELECT id, name, stock FROM products WHERE shop_id = ? AND active = TRUE AND stock <= ? ORDER BY stock, name LIMIT 8", [shopId, LOW_STOCK]),
    db.execute("SELECT COUNT(*) AS count, COALESCE(SUM(total_price), 0) AS amount FROM orders WHERE shop_id = ? AND payment_status = 'unpaid' AND payment_method = 'bank_transfer' AND status <> 'cancelled'", [shopId])
  ]);

  const byDay = new Map(daily.map((row) => [row.day, row]));
  const series = calendar.map((day) => ({ day, revenue: byDay.get(day)?.revenue ?? 0, orders: byDay.get(day)?.orders ?? 0 }));
  const sum = (rows) => {
    const revenue = rows.reduce((total, row) => total + row.revenue, 0);
    const orders = rows.reduce((total, row) => total + row.orders, 0);
    return { revenue, orders, average: orders ? Math.round(revenue / orders) : 0 };
  };
  return {
    days,
    current: sum(series.slice(days)),
    previous: sum(series.slice(0, days)),
    series: series.slice(days),
    statuses: Object.fromEntries(statuses.map(({ status, count }) => [status, count])),
    top_products: topProducts,
    low_stock: lowStock,
    awaiting_transfer: unpaid
  };
}

module.exports = { overview };
