import { lazy, Suspense } from "react";
import { Link, Navigate, Route, Routes } from "react-router";
import { ShopLayout, SiteLayout } from "./components/Layout.jsx";
import { EmptyState } from "./components/ui.jsx";
import { Account } from "./pages/Account.jsx";
import { Advisor } from "./pages/Advisor.jsx";
import { Login, Register } from "./pages/Auth.jsx";
import { Checkout } from "./pages/Checkout.jsx";
import { Compare } from "./pages/Compare.jsx";
import { Landing } from "./pages/Landing.jsx";
import { Product } from "./pages/Product.jsx";
import { Store } from "./pages/Store.jsx";
import { Track } from "./pages/Track.jsx";

// Customers never need the management code, so it is a separate download.
const Manage = lazy(() => import("./pages/manage/Manage.jsx"));

function NotFound() {
  return <div className="frame"><EmptyState title="Không tìm thấy trang"><p className="muted">Đường dẫn có thể đã thay đổi.</p><Link className="button" to="/">Về trang chủ</Link></EmptyState></div>;
}

export function App() {
  return (
    <Suspense fallback={<div className="page-loader" />}>
      <Routes>
        <Route element={<SiteLayout />}>
          <Route index element={<Landing />} />
          <Route path="home" element={<Navigate to="/" replace />} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
          <Route path="account" element={<Account />} />
          <Route path="manage/:slug?/:tab?" element={<Manage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route path="shop/:slug" element={<ShopLayout />}>
          <Route index element={<Store />} />
          <Route path="products/:id" element={<Product />} />
          <Route path="advisor" element={<Advisor />} />
          <Route path="compare" element={<Compare />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="track" element={<Track />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
