import { Heart, Package } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { EmptyState, ErrorNote, OrderLines, OrderProgress, Pagination, Price, ProductImage, StatusBadge } from "../components/ui.jsx";
import { api, shopPath } from "../lib/api.js";
import { formatDateTime, paymentLabel, paymentMethods, specLine } from "../lib/format.js";
import { useRequest, useTitle } from "../lib/hooks.js";
import { useSession, useToast } from "../lib/session.jsx";

function Order({ order, onChange }) {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const store = `/shop/${order.shop_slug}`;
  async function cancel() {
    if (!confirm(`Hủy đơn #${order.id}?`)) return;
    setPending(true);
    try {
      await api(`/account/orders/${order.id}/cancel`, { method: "POST" });
      toast(`Đã hủy đơn #${order.id}.`);
      onChange();
    } catch (error) {
      toast(error.message, { error: true });
    } finally {
      setPending(false);
    }
  }
  return (
    <article className="panel order-detail">
      <header><div><h2>Đơn #{order.id}</h2><p className="muted small"><Link to={store}>{order.shop_name}</Link>, {formatDateTime(order.created_at)}</p></div><StatusBadge status={order.status} /></header>
      <OrderProgress status={order.status} />
      <OrderLines order={order} />
      <p className="muted small">{paymentMethods[order.payment_method]}, {paymentLabel(order).toLowerCase()}</p>
      <div className="button-row">
        <Link className="button small" to={`${store}/track?order=${order.id}`}>{order.payment_method === "bank_transfer" && order.payment_status === "unpaid" && order.status !== "cancelled" ? "Thanh toán" : "Xem chi tiết"}</Link>
        {order.status === "completed" && order.items.slice(0, 1).map((item) => <Link key={item.product_id} className="button small" to={`${store}/products/${item.product_id}#reviews`}>Đánh giá sản phẩm</Link>)}
        {order.status === "pending" && <button type="button" className="button small danger" disabled={pending} onClick={cancel}>Hủy đơn</button>}
      </div>
    </article>
  );
}

function Favorite({ product, onChange }) {
  const toast = useToast();
  async function remove() {
    try {
      await api(`${shopPath(product.shop_slug)}/products/${product.id}/favorite`, { method: "DELETE" });
      onChange();
    } catch (error) {
      toast(error.message, { error: true });
    }
  }
  return (
    <article className="product-card">
      <div className="card-media"><ProductImage src={product.image_url} /></div>
      <div className="card-content">
        <h3><Link className="card-link" to={`/shop/${product.shop_slug}/products/${product.id}`}>{product.name}</Link></h3>
        <p className="card-specs muted">{specLine(product)}</p>
        <Price product={product} />
        <div className="card-actions"><button type="button" className="button small" onClick={remove}>Bỏ yêu thích</button><span className="muted small">{product.shop_name}</span></div>
      </div>
    </article>
  );
}

export function Account() {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const favorites = params.get("tab") === "favorites";
  const page = Math.max(1, Number.parseInt(params.get("page"), 10) || 1);
  const { data, error, reload } = useRequest(user ? `/account/${favorites ? "favorites" : "orders"}?page=${page}` : null);
  useTitle("Tài khoản · White Label Shop");
  if (user === undefined) return <div className="page-loader" />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(`/account${favorites ? "?tab=favorites" : ""}`)}`} replace />;

  const entries = favorites ? data?.products : data?.orders;
  return (
    <div className="frame page">
      <div className="page-heading">
        <div><h1 className="page-title">Tài khoản</h1><p className="muted">{user.name ? `${user.name}, ` : ""}{user.email}</p></div>
        <button type="button" className="button" onClick={() => logout().then(() => navigate("/"))}>Đăng xuất</button>
      </div>
      <nav className="tabs" aria-label="Nội dung tài khoản">
        <Link to="/account" aria-current={favorites ? undefined : "page"}>Đơn hàng</Link>
        <Link to="/account?tab=favorites" aria-current={favorites ? "page" : undefined}>Yêu thích</Link>
      </nav>
      <ErrorNote error={error} />
      {entries?.length === 0 && (
        <EmptyState icon={favorites ? Heart : Package} title={favorites ? "Chưa có sản phẩm yêu thích" : "Bạn chưa có đơn hàng"}><Link className="button" to="/">Xem các cửa hàng</Link></EmptyState>
      )}
      <div className={favorites ? "product-grid four" : "order-grid"}>
        {entries?.map((entry) => favorites ? <Favorite key={entry.id} product={entry} onChange={reload} /> : <Order key={entry.id} order={entry} onChange={reload} />)}
      </div>
      {data && <Pagination page={data.page} total={data.total} pageSize={data.pageSize} onChange={(next) => setParams({ ...(favorites && { tab: "favorites" }), page: String(next) })} />}
    </div>
  );
}
