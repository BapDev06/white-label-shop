import { LogOut, Menu, Moon, Search, ShoppingBag, Sun, UserRound, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { shopPath } from "../lib/api.js";
import { useRequest } from "../lib/hooks.js";
import { useSession } from "../lib/session.jsx";
import { ShopProvider, useShop } from "../lib/shop.jsx";
import { CartDrawer } from "./CartDrawer.jsx";
import { AssistantChat } from "./AssistantChat.jsx";
import { CompareBar } from "./CompareBar.jsx";
import { BrandMark, EmptyState } from "./ui.jsx";

function ThemeToggle() {
  const [theme, setTheme] = useState(document.documentElement.dataset.theme);
  const dark = theme === "dark";
  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try { localStorage.setItem("wls:theme", next); } catch { /* The choice lasts for this page. */ }
  }
  return <button type="button" className="icon-button" onClick={toggle} aria-label={dark ? "Dùng giao diện sáng" : "Dùng giao diện tối"}>{dark ? <Sun size={20} /> : <Moon size={20} />}</button>;
}

function HeaderSearch({ base }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const query = params.get("q") ?? "";
  return (
    <form className="header-search" role="search" onSubmit={(event) => {
      event.preventDefault();
      const q = new FormData(event.currentTarget).get("q").trim();
      navigate(`${base}${q ? `?q=${encodeURIComponent(q)}` : ""}#catalog`);
    }}>
      <Search size={17} aria-hidden="true" />
      <input key={query} name="q" type="search" defaultValue={query} maxLength={100} placeholder="Tìm laptop, CPU, card đồ họa" aria-label="Tìm laptop" />
    </form>
  );
}

function Header() {
  const store = useShop();
  const { user, logout } = useSession();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [location]);

  const { header_message: message, contact_phone: phone } = store?.shop.public_details ?? {};
  const links = store
    ? [[store.base, "Laptop"], [`${store.base}/advisor`, "Tư vấn chọn máy"], [`${store.base}/track`, "Tra cứu đơn"]]
    : [["/", "Cửa hàng"], ["/manage", "Dành cho người bán"]];
  const next = encodeURIComponent(location.pathname + location.search);

  return (
    <header className="site-header">
      <a className="skip-link" href="#main">Đến nội dung</a>
      {(message || phone) && <div className="announcement"><div className="frame"><span>{message}</span>{phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>Hotline {phone}</a>}</div></div>}
      <div className="frame header-bar">
        <Link className="brand" to={store?.base ?? "/"}><BrandMark shop={store?.shop} /><span>{store?.shop.name ?? "White Label Shop"}</span></Link>
        <nav className={menuOpen ? "main-nav open" : "main-nav"} id="main-nav" aria-label="Điều hướng chính">
          {links.map(([to, label]) => <NavLink key={to} to={to} end>{label}</NavLink>)}
        </nav>
        {store && <HeaderSearch base={store.base} />}
        <div className="header-actions">
          <ThemeToggle />
          {user
            ? <Link className="icon-button" to="/account" aria-label={`Tài khoản ${user.name || user.email}`}><UserRound size={20} /></Link>
            : user === null && <Link className="header-login" to={`/login?next=${next}`}>Đăng nhập</Link>}
          {user && !store && <button type="button" className="icon-button header-logout" onClick={logout} aria-label="Đăng xuất"><LogOut size={19} /></button>}
          {store && (
            <button type="button" className="icon-button cart-button" onClick={() => store.setCartOpen(true)} aria-label={`Giỏ hàng, ${store.cartCount} sản phẩm`}>
              <ShoppingBag size={20} />{store.cartCount > 0 && <span aria-hidden="true">{store.cartCount}</span>}
            </button>
          )}
          <button type="button" className="icon-button menu-button" aria-expanded={menuOpen} aria-controls="main-nav" aria-label="Mở menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={21} /> : <Menu size={21} />}</button>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  const store = useShop();
  const { config } = useSession();
  const { contact_email: email, contact_phone: phone, contact_address: address, opening_hours: hours, social_url: social } = store?.shop.public_details ?? {};
  const hasContact = [email, phone, address, hours, social].some(Boolean);
  return (
    <footer className="site-footer">
      <div className="frame footer-grid">
        <div>
          <p className="brand"><BrandMark shop={store?.shop} /><span>{store?.shop.name ?? "White Label Shop"}</span></p>
          <p className="muted">{store ? store.shop.description : "Nền tảng để mỗi cửa hàng laptop có website bán hàng riêng."}</p>
        </div>
        {store && (
          <nav aria-label="Mua sắm">
            <h2>Mua sắm</h2>
            <Link to={store.base}>Tất cả laptop</Link>
            <Link to={`${store.base}?sale=1#catalog`}>Đang giảm giá</Link>
            <Link to={`${store.base}/advisor`}>Tư vấn chọn máy</Link>
          </nav>
        )}
        <nav aria-label="Tài khoản">
          <h2>Tài khoản</h2>
          <Link to="/account">Đơn hàng của tôi</Link>
          <Link to="/account?tab=favorites">Sản phẩm yêu thích</Link>
          <Link to="/manage">Quản trị cửa hàng</Link>
        </nav>
        {hasContact && (
          <address>
            <h2>Liên hệ</h2>
            {phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>}
            {email && <a href={`mailto:${email}`}>{email}</a>}
            {address && <span>{address}</span>}
            {hours && <span>{hours}</span>}
            {/^https?:\/\//i.test(social ?? "") && <a href={social} target="_blank" rel="noopener noreferrer">Mạng xã hội</a>}
          </address>
        )}
      </div>
      <div className="frame footer-bottom muted">
        <span>© {new Date().getFullYear()} {store?.shop.name ?? "White Label Shop"}</span>
        {config.preview && <span>Dữ liệu cửa hàng dùng để thử nghiệm.</span>}
      </div>
    </footer>
  );
}

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) scrollTo(0, 0);
    else document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [pathname, hash]);
  return null;
}

export function SiteLayout() {
  return <><ScrollToTop /><Header /><main id="main"><Outlet /></main><Footer /></>;
}

export function ShopLayout() {
  const { slug } = useParams();
  const { data, error } = useRequest(shopPath(slug));
  if (error) {
    return <><Header /><main id="main" className="frame"><EmptyState title={error.status === 404 ? "Không tìm thấy cửa hàng" : "Chưa thể mở cửa hàng"}><p className="muted">{error.message}</p><Link className="button" to="/">Xem các cửa hàng</Link></EmptyState></main><Footer /></>;
  }
  if (data?.shop.slug !== slug) return <div className="page-loader" role="status"><span className="visually-hidden">Đang tải cửa hàng…</span></div>;
  return (
    <ShopProvider key={slug} shop={data.shop}>
      <SiteLayout />
      <CartDrawer />
      <CompareBar />
      <AssistantChat />
    </ShopProvider>
  );
}
