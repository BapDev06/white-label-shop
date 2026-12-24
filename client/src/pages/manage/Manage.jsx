import { ExternalLink, LayoutDashboard, Package, Plus, ReceiptText, Settings, Store, TicketPercent } from "lucide-react";
import { useState } from "react";
import { Link, Navigate, NavLink, useNavigate, useParams } from "react-router";
import { Dialog, EmptyState, ErrorNote, Field } from "../../components/ui.jsx";
import { api, formValues } from "../../lib/api.js";
import { useAction, useRequest, useTitle } from "../../lib/hooks.js";
import { useSession } from "../../lib/session.jsx";
import { Coupons } from "./Coupons.jsx";
import { Orders } from "./Orders.jsx";
import { Overview } from "./Overview.jsx";
import { Products } from "./Products.jsx";
import { ShopSettings } from "./ShopSettings.jsx";

const tabs = [
  { id: "overview", label: "Tổng quan", icon: LayoutDashboard, page: Overview },
  { id: "orders", label: "Đơn hàng", icon: ReceiptText, page: Orders },
  { id: "products", label: "Sản phẩm", icon: Package, page: Products },
  { id: "coupons", label: "Mã giảm giá", icon: TicketPercent, page: Coupons },
  { id: "settings", label: "Cửa hàng", icon: Settings, page: ShopSettings }
];

const slugify = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

function NewShop({ open, onClose, onCreated }) {
  const [slug, setSlug] = useState("");
  const [edited, setEdited] = useState(false);
  const { run, pending, error } = useAction(async (values) => onCreated((await api("/shops", { method: "POST", body: values })).shop));
  return (
    <Dialog open={open} onClose={onClose} title="Tạo cửa hàng">
      <form className="stack" onSubmit={(event) => { event.preventDefault(); run(formValues(event.currentTarget)); }}>
        <Field label="Tên cửa hàng"><input name="name" maxLength={100} required autoFocus onChange={(event) => { if (!edited) setSlug(slugify(event.target.value)); }} /></Field>
        <Field label="Địa chỉ" hint={`Khách truy cập tại /shop/${slug || "ten-cua-hang"}`}><input name="slug" value={slug} minLength={2} maxLength={60} pattern="[a-z0-9]+(?:-[a-z0-9]+)*" required onChange={(event) => { setEdited(true); setSlug(event.target.value); }} /></Field>
        <Field label="Mô tả ngắn"><textarea name="description" maxLength={500} /></Field>
        <ErrorNote error={error} />
        <button type="submit" className="button primary" disabled={pending}>Tạo cửa hàng</button>
      </form>
    </Dialog>
  );
}

export default function Manage() {
  const { slug, tab = "overview" } = useParams();
  const { user } = useSession();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const { data, error, loading, reload } = useRequest(user ? "/manage/shops" : null);
  useTitle("Quản trị · White Label Shop");

  if (user === undefined) return <div className="page-loader" />;
  if (!user) return <Navigate to="/login?next=/manage" replace />;
  if (error) return <div className="frame page"><ErrorNote error={error} /></div>;
  if (!data) return <div className="page-loader" />;

  const newShop = <NewShop open={creating} onClose={() => setCreating(false)} onCreated={(shop) => { setCreating(false); reload(); navigate(`/manage/${shop.slug}/settings`); }} />;
  if (!data.shops.length) {
    return <div className="frame"><EmptyState icon={Store} title="Mở cửa hàng của bạn"><p className="muted">Đặt tên, chọn màu thương hiệu rồi thêm laptop đầu tiên.</p><button type="button" className="button primary" onClick={() => setCreating(true)}>Tạo cửa hàng</button></EmptyState>{newShop}</div>;
  }
  const shop = data.shops.find((entry) => entry.slug === slug);
  const active = tabs.find(({ id }) => id === tab);
  if (!shop && !slug) return <Navigate to={`/manage/${data.shops[0].slug}`} replace />;
  // A shop that was just created appears once the list has been reloaded.
  if (!shop && loading) return <div className="page-loader" />;
  if (!shop) return <div className="frame"><EmptyState title="Không tìm thấy cửa hàng"><Link className="button" to="/manage">Về trang quản trị</Link></EmptyState></div>;
  if (!active) return <Navigate to={`/manage/${shop.slug}`} replace />;
  const Page = active.page;

  return (
    <div className="manage frame">
      <aside className="manage-side">
        <label className="shop-picker"><span className="visually-hidden">Cửa hàng đang quản lý</span>
          <select value={shop.slug} onChange={(event) => navigate(`/manage/${event.target.value}/${tab}`)}>{data.shops.map((entry) => <option key={entry.id} value={entry.slug}>{entry.name}</option>)}</select>
        </label>
        <nav aria-label="Quản trị cửa hàng">
          {tabs.map(({ id, label, icon: Icon }) => <NavLink key={id} to={`/manage/${shop.slug}${id === "overview" ? "" : `/${id}`}`} end><Icon size={18} aria-hidden="true" />{label}</NavLink>)}
        </nav>
        <div className="manage-side-links">
          <Link to={`/shop/${shop.slug}`}><ExternalLink size={16} aria-hidden="true" />Xem cửa hàng</Link>
          <button type="button" onClick={() => setCreating(true)}><Plus size={16} aria-hidden="true" />Thêm cửa hàng</button>
        </div>
      </aside>
      <div className="manage-main"><Page key={shop.slug} shop={shop} onShopChange={reload} /></div>
      {newShop}
    </div>
  );
}
