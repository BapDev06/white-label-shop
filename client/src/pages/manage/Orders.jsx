import { ReceiptText } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { EmptyState, ErrorNote, OrderLines, Pagination, StatusBadge } from "../../components/ui.jsx";
import { api, formValues, shopPath } from "../../lib/api.js";
import { formatDateTime, orderStatuses, paymentLabel, paymentMethods } from "../../lib/format.js";
import { useRequest } from "../../lib/hooks.js";
import { useToast } from "../../lib/session.jsx";

const nextStep = { pending: ["processing", "Bắt đầu chuẩn bị"], processing: ["shipping", "Chuyển sang đang giao"], shipping: ["completed", "Hoàn tất đơn"] };

function Order({ order, path, onChange }) {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  async function change(url, body, question) {
    if (question && !confirm(question)) return;
    setPending(true);
    try {
      await api(url, { method: "PATCH", body });
      onChange();
    } catch (error) {
      toast(error.message, { error: true });
    } finally {
      setPending(false);
    }
  }
  const setStatus = (status, question) => change(`${path}/${order.id}`, { status }, question);
  const setPayment = (status, question) => change(`${path}/${order.id}/payment`, { payment_status: status }, question);
  const next = nextStep[order.status];
  return (
    <article className="panel order-detail">
      <header><div><h2>Đơn #{order.id}</h2><p className="muted small">{formatDateTime(order.created_at)}</p></div><StatusBadge status={order.status} /></header>
      <div className="order-columns">
        <OrderLines order={order} />
        <dl className="facts">
          <div><dt>Khách hàng</dt><dd>{order.customer_name}<br /><a href={`tel:${order.customer_phone}`}>{order.customer_phone}</a><br /><a href={`mailto:${order.customer_email}`}>{order.customer_email}</a></dd></div>
          <div><dt>Giao đến</dt><dd>{order.shipping_address}</dd></div>
          <div><dt>Thanh toán</dt><dd>{paymentMethods[order.payment_method]}<br />{paymentLabel(order)}{order.payment_method === "bank_transfer" && order.payment_status === "unpaid" && `, nội dung DH${order.id}`}</dd></div>
        </dl>
      </div>
      <div className="button-row">
        {next && <button type="button" className="button primary small" disabled={pending} onClick={() => setStatus(next[0])}>{next[1]}</button>}
        {order.payment_status === "unpaid" && order.status !== "cancelled" && order.payment_method === "bank_transfer" && <button type="button" className="button small" disabled={pending} onClick={() => setPayment("paid")}>Xác nhận đã nhận tiền</button>}
        {order.payment_status === "paid" && order.status === "cancelled" && <button type="button" className="button small" disabled={pending} onClick={() => setPayment("refunded")}>Đã hoàn tiền</button>}
        {["pending", "processing"].includes(order.status) && <button type="button" className="button small danger" disabled={pending} onClick={() => setStatus("cancelled", `Hủy đơn #${order.id}? Số lượng sẽ được trả về tồn kho.`)}>Hủy đơn</button>}
      </div>
    </article>
  );
}

export function Orders({ shop }) {
  const [params, setParams] = useSearchParams();
  const status = params.get("status") ?? "";
  const q = params.get("q") ?? "";
  const page = params.get("page") ?? "1";
  const path = `${shopPath(shop.slug)}/orders`;
  const { data, error, reload } = useRequest(`${path}?${new URLSearchParams({ status, q, page })}`);
  const update = (changes) => setParams(Object.fromEntries(Object.entries({ status, q, ...changes }).filter(([, value]) => value)));
  return (
    <>
      <div className="page-heading">
        <h1 className="page-title">Đơn hàng</h1>
        <form role="search" className="inline-search" onSubmit={(event) => { event.preventDefault(); update({ q: formValues(event.currentTarget).q.trim() }); }}>
          <input key={q} type="search" name="q" defaultValue={q} maxLength={100} placeholder="Mã đơn, tên hoặc số điện thoại" aria-label="Tìm đơn hàng" /><button type="submit" className="button">Tìm</button>
        </form>
      </div>
      <nav className="tabs" aria-label="Lọc trạng thái">
        {[["", "Tất cả"], ...Object.entries(orderStatuses)].map(([value, label]) => <button key={value} type="button" aria-pressed={status === value} onClick={() => update({ status: value })}>{label}</button>)}
      </nav>
      <ErrorNote error={error} />
      {data?.orders.length === 0 && <EmptyState icon={ReceiptText} title={q || status ? "Không có đơn phù hợp" : "Chưa có đơn hàng"} />}
      <div className="stack">{data?.orders.map((order) => <Order key={order.id} order={order} path={path} onChange={reload} />)}</div>
      {data && <Pagination page={data.page} total={data.total} pageSize={data.pageSize} onChange={(next) => update({ page: String(next) })} />}
    </>
  );
}
