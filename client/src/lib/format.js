const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium" });

export const money = (value) => currency.format(value);
export const count = (value) => number.format(value);
export const formatDateTime = (value) => dateTime.format(new Date(value));
export const formatDate = (value) => date.format(new Date(value));

/** 1.250.000.000 → "1,25 tỷ". Used where a full amount would not fit. */
export function shortMoney(value) {
  if (value >= 1e9) return `${number.format(value / 1e9)} tỷ`;
  if (value >= 1e6) return `${number.format(Math.round(value / 1e5) / 10)} triệu`;
  return money(value);
}

export const storage = (gigabytes) => gigabytes >= 1024 ? `${number.format(gigabytes / 1024)}\u00a0TB` : `${gigabytes}\u00a0GB`;

export const discountPercent = ({ price, compare_at_price }) => compare_at_price > price ? Math.round((1 - price / compare_at_price) * 100) : 0;

/** Short configuration line shown on cards. */
export function specLine(product) {
  const parts = [product.cpu, product.gpu, product.ram_gb && `${product.ram_gb}\u00a0GB RAM`, product.storage_gb && storage(product.storage_gb)].filter(Boolean);
  return parts.length ? parts.join(" · ") : product.specifications;
}

export const orderStatuses = { pending: "Chờ xử lý", processing: "Đang chuẩn bị", shipping: "Đang giao", completed: "Hoàn tất", cancelled: "Đã hủy" };
export const paymentMethods = { cod: "Thanh toán khi nhận hàng", bank_transfer: "Chuyển khoản ngân hàng" };
export const paymentStatuses = { unpaid: "Chưa thanh toán", paid: "Đã thanh toán", refunded: "Đã hoàn tiền" };
export const paymentLabel = (order) => order.status === "cancelled" && order.payment_status === "paid" ? "Chờ hoàn tiền" : paymentStatuses[order.payment_status];
