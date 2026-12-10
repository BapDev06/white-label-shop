const { createHash } = require("node:crypto");
const { HttpError } = require("../lib/validation");

const transitions = {
  pending: ["processing", "cancelled"],
  processing: ["shipping", "cancelled"],
  shipping: ["completed"],
  completed: [],
  cancelled: []
};

async function transaction(pool, work) {
  const db = await pool.getConnection();
  try {
    await db.beginTransaction();
    const result = await work(db);
    await db.commit();
    return result;
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}

async function previousCheckout(db, shopId, key, fingerprint) {
  const [[order]] = await db.execute("SELECT id, total_price, status, request_hash FROM orders WHERE shop_id = ? AND checkout_key = ?", [shopId, key]);
  if (!order) return null;
  const { request_hash, ...receipt } = order;
  if (request_hash !== fingerprint) throw new HttpError(409, "Mã đặt hàng đã gắn với nội dung khác. Hãy tải lại giỏ hàng.");
  return receipt;
}

async function create(pool, shopId, { key, customer, items, expectedTotal }) {
  const { name, email, phone, address } = customer;
  const fingerprint = createHash("sha256").update(JSON.stringify({ customer, items })).digest("hex");

  try {
    const order = await transaction(pool, async (db) => {
      const [result] = await db.execute(`
        INSERT INTO orders (shop_id, checkout_key, request_hash, customer_name, customer_email, customer_phone, shipping_address)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `, [shopId, key, fingerprint, name, email, phone, address]);
      const orderId = result.insertId;
      const [products] = await db.execute(`
        SELECT id, name, price, stock, active FROM products
        WHERE shop_id = ? AND id IN (${items.map(() => "?").join(", ")}) ORDER BY id FOR UPDATE
      `, [shopId, ...items.map((item) => item.productId)]);
      const byId = new Map(products.map((product) => [product.id, product]));
      let total = 0;

      for (const { productId, quantity } of items) {
        const product = byId.get(productId);
        if (!product?.active || product.stock < quantity) {
          throw new HttpError(409, "Một sản phẩm không còn đủ hàng. Hãy kiểm tra lại giỏ hàng.");
        }
        total += product.price * quantity;
        await db.execute("UPDATE products SET stock = stock - ?, version = version + 1 WHERE shop_id = ? AND id = ?", [quantity, shopId, productId]);
        await db.execute("INSERT INTO order_items (shop_id, order_id, product_id, product_name, unit_price, quantity) VALUES (?, ?, ?, ?, ?, ?)", [shopId, orderId, productId, product.name, product.price, quantity]);
      }
      if (expectedTotal != null && total !== expectedTotal) {
        throw new HttpError(409, "Giá sản phẩm vừa thay đổi. Hãy kiểm tra lại tổng tiền trong giỏ hàng.");
      }
      await db.execute("UPDATE orders SET total_price = ? WHERE shop_id = ? AND id = ?", [total, shopId, orderId]);
      return { id: orderId, total_price: total, status: "pending" };
    });
    return { order, created: true };
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const order = await previousCheckout(pool, shopId, key, fingerprint);
      if (order) return { order, created: false };
    }
    throw error;
  }
}

async function list(db, shopId, page) {
  const pageSize = 20;
  const [orders] = await db.execute(`
    SELECT id, customer_name, customer_email, customer_phone, shipping_address, total_price, status, created_at
    FROM orders WHERE shop_id = ? ORDER BY id DESC LIMIT ? OFFSET ?
  `, [shopId, String(pageSize), String((page - 1) * pageSize)]);
  const [[{ total }]] = await db.execute("SELECT COUNT(*) AS total FROM orders WHERE shop_id = ?", [shopId]);
  if (!orders.length) return { orders, total, page, pageSize };

  const [lines] = await db.execute(`
    SELECT order_id, product_name, unit_price, quantity FROM order_items
    WHERE shop_id = ? AND order_id IN (${orders.map(() => "?").join(", ")}) ORDER BY product_id
  `, [shopId, ...orders.map(({ id }) => id)]);
  const byOrder = new Map(orders.map((order) => [order.id, Object.assign(order, { items: [] })]));
  for (const { order_id, ...item } of lines) byOrder.get(order_id)?.items.push(item);
  return { orders, total, page, pageSize };
}

async function updateStatus(pool, shopId, orderId, status) {
  return transaction(pool, async (db) => {
    const [[order]] = await db.execute("SELECT status FROM orders WHERE shop_id = ? AND id = ? FOR UPDATE", [shopId, orderId]);
    if (!order) throw new HttpError(404, "Không tìm thấy đơn hàng.");
    if (order.status === status) return;
    if (!transitions[order.status].includes(status)) throw new HttpError(409, "Không thể chuyển đơn hàng sang trạng thái này.");

    if (status === "cancelled") {
      const [items] = await db.execute("SELECT product_id, quantity FROM order_items WHERE shop_id = ? AND order_id = ? ORDER BY product_id", [shopId, orderId]);
      for (const { product_id, quantity } of items) {
        await db.execute("UPDATE products SET stock = stock + ?, version = version + 1 WHERE shop_id = ? AND id = ?", [quantity, shopId, product_id]);
      }
    }

    await db.execute("UPDATE orders SET status = ? WHERE shop_id = ? AND id = ?", [status, shopId, orderId]);
  });
}

module.exports = { create, list, updateStatus };
