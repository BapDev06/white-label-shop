const { createHash } = require("node:crypto");
const { HttpError } = require("../lib/validation");
const Coupon = require("./Coupon");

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

async function previousCheckout(db, shopId, userId, key, fingerprint) {
  const [[order]] = await db.execute("SELECT id, total_price, discount, status, payment_method, payment_status, request_hash, user_id FROM orders WHERE shop_id = ? AND checkout_key = ?", [shopId, key]);
  if (!order) return null;
  const { request_hash, user_id, ...receipt } = order;
  if (request_hash !== fingerprint || user_id !== userId) throw new HttpError(409, "Mã đặt hàng đã gắn với nội dung hoặc tài khoản khác.");
  return receipt;
}

async function create(pool, shopId, { key, customer, items, expectedTotal, couponCode = null, paymentMethod = "cod", userId = null }) {
  const { name, email, phone, address } = customer;
  const fingerprint = createHash("sha256").update(JSON.stringify({ customer, items, couponCode, paymentMethod })).digest("hex");

  try {
    const order = await transaction(pool, async (db) => {
      const [result] = await db.execute(`
        INSERT INTO orders (shop_id, user_id, checkout_key, request_hash, customer_name, customer_email, customer_phone, shipping_address, payment_method)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [shopId, userId, key, fingerprint, name, email, phone, address, paymentMethod]);
      const orderId = result.insertId;
      const [products] = await db.execute(`
        SELECT id, name, price, stock, active FROM products
        WHERE shop_id = ? AND id IN (${items.map(() => "?").join(", ")}) ORDER BY id FOR UPDATE
      `, [shopId, ...items.map((item) => item.productId)]);
      const byId = new Map(products.map((product) => [product.id, product]));
      let subtotal = 0;

      for (const { productId, quantity } of items) {
        const product = byId.get(productId);
        if (!product?.active || product.stock < quantity) {
          throw new HttpError(409, "Một sản phẩm không còn đủ hàng. Hãy kiểm tra lại giỏ hàng.");
        }
        subtotal += product.price * quantity;
        await db.execute("UPDATE products SET stock = stock - ?, version = version + 1 WHERE shop_id = ? AND id = ?", [quantity, shopId, productId]);
        await db.execute("INSERT INTO order_items (shop_id, order_id, product_id, product_name, unit_price, quantity) VALUES (?, ?, ?, ?, ?, ?)", [shopId, orderId, productId, product.name, product.price, quantity]);
      }

      let discount = 0;
      if (couponCode) {
        const coupon = await Coupon.find(db, shopId, couponCode, { lock: true });
        discount = Coupon.discountFor(coupon, subtotal);
        await Coupon.use(db, coupon.id);
      }
      const total = subtotal - discount;
      if (expectedTotal != null && total !== expectedTotal) {
        throw new HttpError(409, "Giá sản phẩm vừa thay đổi. Hãy kiểm tra lại tổng tiền trong giỏ hàng.");
      }
      await db.execute("UPDATE orders SET total_price = ?, discount = ?, coupon_code = ? WHERE shop_id = ? AND id = ?", [total, discount, couponCode, shopId, orderId]);
      return { id: orderId, total_price: total, discount, status: "pending", payment_method: paymentMethod, payment_status: "unpaid" };
    });
    return { order, created: true };
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      const order = await previousCheckout(pool, shopId, userId, key, fingerprint);
      if (order) return { order, created: false };
    }
    throw error;
  }
}

async function listPage(db, condition, values, page) {
  const pageSize = 20;
  const [orders] = await db.execute(`
    SELECT o.id, o.shop_id, o.customer_name, o.customer_email, o.customer_phone, o.shipping_address,
           o.total_price, o.discount, o.coupon_code, o.payment_method, o.payment_status, o.status, o.created_at, s.slug AS shop_slug, s.name AS shop_name
    FROM orders o JOIN shops s ON s.id = o.shop_id
    WHERE ${condition} ORDER BY o.created_at DESC, o.id DESC LIMIT ? OFFSET ?
  `, [...values, String(pageSize), String((page - 1) * pageSize)]);
  const [[{ total }]] = await db.execute(`SELECT COUNT(*) AS total FROM orders o WHERE ${condition}`, values);
  if (!orders.length) return { orders, total, page, pageSize };

  const [lines] = await db.execute(`
    SELECT order_id, product_id, product_name, unit_price, quantity FROM order_items
    WHERE (shop_id, order_id) IN (${orders.map(() => "(?, ?)").join(", ")}) ORDER BY product_id
  `, orders.flatMap(({ shop_id, id }) => [shop_id, id]));
  const byOrder = new Map(orders.map((order) => [order.id, Object.assign(order, { items: [] })]));
  for (const { order_id, ...item } of lines) byOrder.get(order_id)?.items.push(item);
  return { orders, total, page, pageSize };
}

function list(db, shopId, page, { status, q } = {}) {
  const where = ["o.shop_id = ?"];
  const values = [shopId];
  if (status) {
    where.push("o.status = ?");
    values.push(status);
  }
  if (q) {
    const match = `%${q.replace(/[!%_]/g, "!$&")}%`;
    where.push("(CAST(o.id AS CHAR) = ? OR o.customer_name LIKE ? ESCAPE '!' OR o.customer_phone LIKE ? ESCAPE '!')");
    values.push(q.replace(/^(?:#|DH)/i, ""), match, match);
  }
  return listPage(db, where.join(" AND "), values, page);
}

async function find(db, shopId, orderId) {
  const { orders: [order] } = await listPage(db, "o.shop_id = ? AND o.id = ?", [shopId, orderId], 1);
  if (!order) return undefined;
  const [[{ user_id }]] = await db.execute("SELECT user_id FROM orders WHERE shop_id = ? AND id = ?", [shopId, orderId]);
  return { ...order, user_id };
}

function listForUser(db, userId, page) {
  return listPage(db, "o.user_id = ?", [userId], page);
}

async function updateStatus(pool, orderId, status, { shopId, userId }) {
  return transaction(pool, async (db) => {
    const scope = userId != null ? ["user_id", userId] : ["shop_id", shopId];
    const [[order]] = await db.execute(`SELECT shop_id, status, coupon_code FROM orders WHERE id = ? AND ${scope[0]} = ? FOR UPDATE`, [orderId, scope[1]]);
    if (!order) throw new HttpError(404, "Không tìm thấy đơn hàng.");
    if (order.status === status) return;
    if (userId != null && order.status !== "pending") throw new HttpError(409, "Chỉ có thể hủy đơn đang chờ xử lý.");
    if (!transitions[order.status].includes(status)) throw new HttpError(409, "Không thể chuyển đơn hàng sang trạng thái này.");

    if (status === "cancelled") {
      const [items] = await db.execute("SELECT product_id, quantity FROM order_items WHERE shop_id = ? AND order_id = ? ORDER BY product_id", [order.shop_id, orderId]);
      for (const { product_id, quantity } of items) {
        await db.execute("UPDATE products SET stock = stock + ?, version = version + 1 WHERE shop_id = ? AND id = ?", [quantity, order.shop_id, product_id]);
      }
      if (order.coupon_code) await Coupon.release(db, order.shop_id, order.coupon_code);
    }
    if (status === "completed") {
      // Cash is collected on delivery, so finishing a COD order also settles it.
      await db.execute("UPDATE orders SET payment_status = 'paid' WHERE shop_id = ? AND id = ? AND payment_method = 'cod' AND payment_status = 'unpaid'", [order.shop_id, orderId]);
    }

    await db.execute("UPDATE orders SET status = ? WHERE shop_id = ? AND id = ?", [status, order.shop_id, orderId]);
  });
}

const paymentTransitions = { unpaid: ["paid"], paid: ["unpaid", "refunded"], refunded: [] };

async function updatePayment(pool, shopId, orderId, paymentStatus) {
  return transaction(pool, async (db) => {
    const [[order]] = await db.execute("SELECT payment_status FROM orders WHERE shop_id = ? AND id = ? FOR UPDATE", [shopId, orderId]);
    if (!order) throw new HttpError(404, "Không tìm thấy đơn hàng.");
    if (order.payment_status === paymentStatus) return;
    if (!paymentTransitions[order.payment_status].includes(paymentStatus)) throw new HttpError(409, "Không thể chuyển thanh toán sang trạng thái này.");
    await db.execute("UPDATE orders SET payment_status = ? WHERE shop_id = ? AND id = ?", [paymentStatus, shopId, orderId]);
  });
}

module.exports = { create, find, list, listForUser, updateStatus, updatePayment };
