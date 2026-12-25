import { CircleCheck, Copy } from "lucide-react";
import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { ErrorNote, Field, OrderLines, OrderProgress, StatusBadge } from "../components/ui.jsx";
import { api, formValues, shopPath } from "../lib/api.js";
import { formatDateTime, money, paymentLabel, paymentMethods } from "../lib/format.js";
import { useTitle } from "../lib/hooks.js";
import { rememberedPhone, rememberOrder } from "../lib/orders.js";
import { useSession, useToast } from "../lib/session.jsx";
import { useShop } from "../lib/shop.jsx";

function CopyRow({ label, value, display = value }) {
  const toast = useToast();
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(value));
      toast(`Đã sao chép ${label.toLowerCase()}.`);
    } catch {
      toast("Trình duyệt không cho sao chép. Hãy chọn và chép thủ công.", { error: true });
    }
  }
  return <div><dt>{label}</dt><dd>{display}<button type="button" className="icon-button" onClick={copy} aria-label={`Sao chép ${label.toLowerCase()}`}><Copy size={15} /></button></dd></div>;
}

function Transfer({ transfer }) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    let current = true;
    QRCode.toDataURL(transfer.qr, { margin: 1, width: 440, errorCorrectionLevel: "M" }).then((url) => { if (current) setImage(url); });
    return () => { current = false; };
  }, [transfer.qr]);
  return (
    <section className="transfer" aria-labelledby="transfer-title">
      {image && <img src={image} width="220" height="220" alt="Mã VietQR để chuyển khoản" />}
      <div>
        <h2 id="transfer-title">Quét mã để thanh toán</h2>
        <p className="muted">Mở ứng dụng ngân hàng và quét mã. Số tiền và nội dung đã được điền sẵn.</p>
        <dl>
          <div><dt>Ngân hàng</dt><dd>{transfer.bank}</dd></div>
          <div><dt>Chủ tài khoản</dt><dd>{transfer.account_name}</dd></div>
          <CopyRow label="Số tài khoản" value={transfer.account_number} />
          <CopyRow label="Số tiền" value={transfer.amount} display={money(transfer.amount)} />
          <CopyRow label="Nội dung" value={transfer.content} />
        </dl>
        <p className="muted small">Cửa hàng xác nhận sau khi nhận được tiền. Trang này tự cập nhật.</p>
      </div>
    </section>
  );
}

export function Track() {
  const { shop } = useShop();
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const orderId = params.get("order") ?? "";
  const [phone, setPhone] = useState(() => rememberedPhone(shop.slug, orderId));
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);
  useTitle(`Tra cứu đơn · ${shop.name}`);

  const lookup = useCallback(async (id, number, { quiet = false } = {}) => {
    if (!quiet) setPending(true);
    try {
      const data = await api(`${shopPath(shop.slug)}/orders/lookup`, { method: "POST", body: { order_id: id, phone: number } });
      setResult(data);
      setError(null);
      return true;
    } catch (failure) {
      if (!quiet) {
        setResult(null);
        setError(failure);
      }
      return false;
    } finally {
      if (!quiet) setPending(false);
    }
  }, [shop.slug]);

  useEffect(() => {
    if (/^\d+$/.test(orderId) && (phone || user)) lookup(orderId, phone);
    // Runs for the order in the address bar; typing a new number submits the form instead.
    // The user is a dependency because the account that placed the order needs no phone number.
  }, [orderId, user, lookup]);

  const waiting = Boolean(result?.transfer);
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => { if (!document.hidden) lookup(orderId, phone, { quiet: true }); }, 15000);
    return () => clearInterval(timer);
  }, [waiting, orderId, phone, lookup]);

  async function submit(event) {
    event.preventDefault();
    const values = formValues(event.currentTarget);
    const id = values.order_id.replace(/\D/g, "");
    setPhone(values.phone);
    if (!await lookup(id, values.phone)) return;
    rememberOrder(shop.slug, id, values.phone);
    if (id !== orderId) setParams({ order: id });
  }

  const order = result?.order;
  const placed = params.get("placed") === "1" && order && String(order.id) === orderId;
  return (
    <div className="frame page narrow">
      {placed
        ? <div className="placed"><CircleCheck size={40} strokeWidth={1.6} aria-hidden="true" /><h1 className="page-title">Đã nhận đơn #{order.id}</h1><p className="muted">Lưu lại mã đơn và số điện thoại để theo dõi đơn hàng.</p></div>
        : (
          <>
            <h1 className="page-title">Tra cứu đơn</h1>
            <form className="lookup-form" onSubmit={submit}>
              <Field label="Mã đơn"><input key={orderId} name="order_id" inputMode="numeric" defaultValue={orderId} placeholder="Ví dụ 128" required /></Field>
              <Field label="Số điện thoại đặt hàng"><input name="phone" type="tel" autoComplete="tel" defaultValue={phone} minLength={5} maxLength={32} required /></Field>
              <button type="submit" className="button primary" disabled={pending}>Xem đơn</button>
            </form>
          </>
        )}
      <ErrorNote error={error} />
      {waiting && <Transfer transfer={result.transfer} />}
      {order && (
        <article className="panel order-detail">
          <header><div><h2>Đơn #{order.id}</h2><p className="muted small">{formatDateTime(order.created_at)}</p></div><StatusBadge status={order.status} /></header>
          <OrderProgress status={order.status} />
          <OrderLines order={order} />
          <dl className="facts">
            <div><dt>Thanh toán</dt><dd>{paymentMethods[order.payment_method]}, {paymentLabel(order).toLowerCase()}</dd></div>
            <div><dt>Giao đến</dt><dd>{order.customer_name}, {order.shipping_address}</dd></div>
          </dl>
        </article>
      )}
    </div>
  );
}
