import { Star, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { discountPercent, money, orderStatuses } from "../lib/format.js";

const shots = ["air", "gaming", "pro", "studio"];

/** A product photo. The demo catalog keeps four laptops in one file and picks one with #air, #gaming, #pro or #studio. */
export function ProductImage({ src, alt = "", eager = false }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) {
    return (
      <span className="product-image empty" role={alt ? "img" : undefined} aria-label={alt || undefined}>
        <svg viewBox="0 0 64 44" aria-hidden="true"><path d="M12 6h40v26H12zM5 38h54" /></svg>
      </span>
    );
  }
  const [url, shot] = src.split("#");
  const sprite = url === "/assets/laptops/catalog.jpg" && shots.includes(shot) ? shot : undefined;
  return (
    <span className="product-image" data-shot={sprite}>
      <img src={url} alt={alt} loading={eager ? "eager" : "lazy"} decoding="async" onError={() => setFailed(true)} />
    </span>
  );
}

export function Price({ product, large = false }) {
  const percent = discountPercent(product);
  return (
    <p className={large ? "price large" : "price"}>
      <strong>{money(product.price)}</strong>
      {percent > 0 && <><s><span className="visually-hidden">Giá gốc </span>{money(product.compare_at_price)}</s><span className="price-off">−{percent}%</span></>}
    </p>
  );
}

export function Stars({ value, count: total, size = 15 }) {
  return (
    <span className="stars">
      <span className="stars-track" role="img" aria-label={`${value.toLocaleString("vi-VN")} trên 5 sao`}>
        {["base", "filled"].map((layer) => (
          <span key={layer} className={layer} aria-hidden="true" style={layer === "filled" ? { inlineSize: `${value / 5 * 100}%` } : undefined}>
            {[1, 2, 3, 4, 5].map((step) => <Star key={step} size={size} />)}
          </span>
        ))}
      </span>
      {total != null && <span className="muted">{value.toLocaleString("vi-VN")} ({total})</span>}
    </span>
  );
}

export function StatusBadge({ status }) {
  return <span className="badge" data-status={status}>{orderStatuses[status]}</span>;
}

/** Native dialog, so focus trapping, Escape and the inert background come from the browser. */
export function Dialog({ open, onClose, title, className = "", children }) {
  const element = useRef(null);
  useEffect(() => {
    const dialog = element.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={element} className={`dialog ${className}`} aria-label={title} onClose={onClose}
      onPointerDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      {open && (
        <div className="dialog-body">
          <header className="dialog-header">
            <h2>{title}</h2>
            <button type="button" className="icon-button" onClick={onClose} aria-label="Đóng"><X size={20} /></button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function ErrorNote({ error }) {
  return error ? <p className="note error" role="alert">{error.message}</p> : null;
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="empty-state">
      {Icon && <Icon size={30} strokeWidth={1.5} aria-hidden="true" />}
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Pagination({ page, total, pageSize, onChange }) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  if (last <= 1) return null;
  return (
    <nav className="pagination" aria-label="Chuyển trang">
      <button type="button" className="button" disabled={page <= 1} onClick={() => onChange(page - 1)}>Trước</button>
      <span className="muted">Trang {page} / {last}</span>
      <button type="button" className="button" disabled={page >= last} onClick={() => onChange(page + 1)}>Tiếp</button>
    </nav>
  );
}

export function Field({ label, hint, wide = false, children }) {
  return (
    <label className={wide ? "field wide" : "field"}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function BrandMark({ shop }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="brand-mark" aria-hidden="true">
      {shop?.logo_url && !failed ? <img src={shop.logo_url} alt="" onError={() => setFailed(true)} /> : (shop?.name ?? "W").slice(0, 1).toUpperCase()}
    </span>
  );
}

const steps = ["pending", "processing", "shipping", "completed"];

export function OrderProgress({ status }) {
  if (status === "cancelled") return null;
  const current = steps.indexOf(status);
  return (
    <ol className="order-progress" aria-label="Tiến trình đơn hàng">
      {steps.map((step, index) => (
        <li key={step} className={index <= current ? "reached" : ""} aria-current={index === current ? "step" : undefined}>{orderStatuses[step]}</li>
      ))}
    </ol>
  );
}

export function OrderLines({ order }) {
  return (
    <div className="order-lines">
      <ul>
        {order.items.map((item) => (
          <li key={item.product_id}><span>{item.quantity} × {item.product_name}</span><span>{money(item.unit_price * item.quantity)}</span></li>
        ))}
        {order.discount > 0 && <li className="muted"><span>Giảm giá{order.coupon_code ? ` (${order.coupon_code})` : ""}</span><span>−{money(order.discount)}</span></li>}
      </ul>
      <p className="order-total"><span>Tổng cộng</span><strong>{money(order.total_price)}</strong></p>
    </div>
  );
}
