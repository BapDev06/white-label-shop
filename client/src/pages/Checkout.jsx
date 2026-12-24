import { Banknote, QrCode, ShoppingBag } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { CartItems } from "../components/CartDrawer.jsx";
import { EmptyState, ErrorNote, Field } from "../components/ui.jsx";
import { api, formValues, shopPath } from "../lib/api.js";
import { money } from "../lib/format.js";
import { useAction, useTitle } from "../lib/hooks.js";
import { rememberOrder } from "../lib/orders.js";
import { useSession } from "../lib/session.jsx";
import { useShop } from "../lib/shop.jsx";

/** crypto.randomUUID is missing on plain-HTTP origins, for example when testing from a phone on the local network. */
function newCheckoutKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = bytes[6] & 15 | 64;
  bytes[8] = bytes[8] & 63 | 128;
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

function useCoupon() {
  const { shop, cart, setCart, subtotal } = useShop();
  const [result, setResult] = useState({ discount: 0, error: null, checking: false });
  const code = cart.coupon;
  const checked = useRef(0);

  useEffect(() => {
    const request = ++checked.current;
    if (!code || !subtotal) return setResult({ discount: 0, error: null, checking: false });
    setResult({ discount: 0, error: null, checking: true });
    api(`${shopPath(shop.slug)}/coupons/check`, { method: "POST", body: { code, subtotal } })
      .then(({ discount }) => { if (request === checked.current) setResult({ discount, error: null, checking: false }); })
      .catch((error) => { if (request === checked.current) setResult({ discount: 0, error, checking: false }); });
  }, [code, shop.slug, subtotal]);

  const setCode = (value) => setCart((previous) => ({ ...previous, coupon: value, key: null }));
  return { code, ...result, setCode };
}

function CouponForm({ coupon }) {
  if (coupon.code && !coupon.error) {
    return <p className="coupon-applied"><span>Mã <strong>{coupon.code}</strong></span><button type="button" className="link-button" onClick={() => coupon.setCode(null)}>Bỏ mã</button></p>;
  }
  return (
    <form className="coupon-form" onSubmit={(event) => { event.preventDefault(); coupon.setCode(formValues(event.currentTarget).code.trim().toUpperCase() || null); }}>
      <input name="code" defaultValue={coupon.code ?? ""} placeholder="Mã giảm giá" aria-label="Mã giảm giá" maxLength={24} autoCapitalize="characters" />
      <button type="submit" className="button">Áp dụng</button>
      <ErrorNote error={coupon.error} />
    </form>
  );
}

export function Checkout() {
  const { shop, base, cart, setCart, subtotal, refreshCart } = useShop();
  const { user } = useSession();
  const navigate = useNavigate();
  const coupon = useCoupon();
  const [method, setMethod] = useState("cod");
  const total = subtotal - coupon.discount;
  const unavailable = cart.items.some(({ product, quantity }) => quantity > product.stock);
  useTitle(`Đặt hàng · ${shop.name}`);

  const { run, pending, error } = useAction(async (values) => {
    // The same key is sent when a request is repeated, so a lost response cannot create a second order.
    const key = cart.key ?? newCheckoutKey();
    setCart((previous) => ({ ...previous, key }));
    try {
      const { order } = await api(`${shopPath(shop.slug)}/orders`, {
        method: "POST",
        body: {
          ...values, checkout_key: key, expected_total: total, account_checkout: Boolean(user), payment_method: method,
          coupon_code: coupon.code && !coupon.error ? coupon.code : null,
          items: cart.items.map(({ product, quantity }) => ({ product_id: product.id, quantity }))
        }
      });
      rememberOrder(shop.slug, order.id, values.customer_phone);
      navigate(`${base}/track?order=${order.id}&placed=1`, { replace: true });
      setCart({ items: [], coupon: null, key: null });
    } catch (failure) {
      if (failure.status === 409) {
        setCart((previous) => ({ ...previous, key: null }));
        await refreshCart().catch(() => { /* The original message is more useful. */ });
      }
      throw failure;
    }
  });

  if (!cart.items.length) {
    return <div className="frame"><EmptyState icon={ShoppingBag} title="Giỏ hàng đang trống"><Link className="button primary" to={`${base}#catalog`}>Xem laptop</Link></EmptyState></div>;
  }
  return (
    <div className="frame page">
      <h1 className="page-title">Đặt hàng</h1>
      <div className="checkout">
        <form id="checkout-form" className="stack" key={user?.id ?? "guest"} onSubmit={(event) => { event.preventDefault(); run(formValues(event.currentTarget)); }}>
          {user === null && <p className="note"><Link to={`/login?next=${encodeURIComponent(`${base}/checkout`)}`}>Đăng nhập</Link> để lưu đơn vào tài khoản, hoặc tiếp tục đặt hàng mà không cần tài khoản.</p>}
          <h2>Thông tin giao hàng</h2>
          <div className="form-grid">
            <Field label="Họ tên"><input name="customer_name" autoComplete="name" maxLength={100} defaultValue={user?.name ?? ""} required /></Field>
            <Field label="Số điện thoại" hint="Dùng để tra cứu đơn."><input name="customer_phone" type="tel" autoComplete="tel" minLength={5} maxLength={32} required /></Field>
            <Field label="Email" wide><input name="customer_email" type="email" autoComplete="email" maxLength={100} defaultValue={user?.email ?? ""} required /></Field>
            <Field label="Địa chỉ giao hàng" wide><textarea name="shipping_address" autoComplete="street-address" maxLength={500} placeholder="Số nhà, đường, phường/xã, tỉnh/thành phố" required /></Field>
          </div>
          <fieldset className="payment-options">
            <legend>Thanh toán</legend>
            <label className="choice"><input type="radio" checked={method === "cod"} onChange={() => setMethod("cod")} /><Banknote size={22} aria-hidden="true" /><span>Khi nhận hàng<small className="muted">Trả tiền mặt cho người giao</small></span></label>
            {shop.payment_details && <label className="choice"><input type="radio" checked={method === "bank_transfer"} onChange={() => setMethod("bank_transfer")} /><QrCode size={22} aria-hidden="true" /><span>Chuyển khoản bằng mã QR<small className="muted">Mã VietQR hiện ngay sau khi đặt</small></span></label>}
          </fieldset>
        </form>
        <aside className="summary" aria-label="Tóm tắt đơn hàng">
          <CartItems />
          <CouponForm coupon={coupon} />
          <dl>
            <div><dt>Tạm tính</dt><dd>{money(subtotal)}</dd></div>
            {coupon.discount > 0 && <div><dt>Giảm giá</dt><dd>−{money(coupon.discount)}</dd></div>}
            <div className="grand"><dt>Tổng cộng</dt><dd>{money(total)}</dd></div>
          </dl>
          <ErrorNote error={error} />
          <button type="submit" form="checkout-form" className="button primary large block" disabled={pending || unavailable || coupon.checking}>{unavailable ? "Hãy chỉnh lại số lượng" : pending ? "Đang đặt hàng…" : "Đặt hàng"}</button>
        </aside>
      </div>
    </div>
  );
}
