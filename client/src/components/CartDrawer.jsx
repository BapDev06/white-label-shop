import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { money } from "../lib/format.js";
import { useShop } from "../lib/shop.jsx";
import { Dialog, EmptyState, ErrorNote, ProductImage } from "./ui.jsx";

export function CartItems() {
  const { base, cart, setQuantity } = useShop();
  return (
    <ul className="cart-items">
      {cart.items.map(({ product, quantity }) => (
        <li key={product.id}>
          <ProductImage src={product.image_url} />
          <div>
            <Link to={`${base}/products/${product.id}`}>{product.name}</Link>
            <p>{money(product.price * quantity)}</p>
            {quantity > product.stock && <p className="error-text">{product.stock ? `Chỉ còn ${product.stock} máy` : "Đã hết hàng, hãy bỏ khỏi giỏ"}</p>}
            <div className="stepper">
              <button type="button" onClick={() => setQuantity(product.id, quantity - 1)} aria-label={quantity === 1 ? `Bỏ ${product.name}` : `Giảm số lượng ${product.name}`}>{quantity === 1 ? <Trash2 size={15} /> : <Minus size={15} />}</button>
              <span aria-label="Số lượng">{quantity}</span>
              <button type="button" disabled={quantity >= product.stock} onClick={() => setQuantity(product.id, quantity + 1)} aria-label={`Tăng số lượng ${product.name}`}><Plus size={15} /></button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function CartDrawer() {
  const { base, cart, subtotal, cartOpen, setCartOpen, refreshCart } = useShop();
  const [error, setError] = useState(null);
  const location = useLocation();
  const unavailable = cart.items.some(({ product, quantity }) => quantity > product.stock);

  useEffect(() => setCartOpen(false), [location.pathname, setCartOpen]);
  useEffect(() => {
    if (!cartOpen) return;
    setError(null);
    refreshCart().catch(setError);
    // Prices are refreshed once each time the drawer opens, not on every quantity change.
  }, [cartOpen]);

  return (
    <Dialog open={cartOpen} onClose={() => setCartOpen(false)} title="Giỏ hàng" className="drawer">
      {cart.items.length ? (
        <>
          <CartItems />
          <div className="drawer-footer">
            <ErrorNote error={error} />
            <p className="order-total"><span>Tạm tính</span><strong>{money(subtotal)}</strong></p>
            {unavailable
              ? <button type="button" className="button primary block" disabled>Hãy chỉnh lại số lượng</button>
              : <Link className="button primary block" to={`${base}/checkout`}>Đặt hàng</Link>}
          </div>
        </>
      ) : (
        <EmptyState icon={ShoppingBag} title="Giỏ hàng đang trống">
          <p className="muted">Chưa biết chọn máy nào? Trả lời vài câu để được gợi ý.</p>
          <Link className="button" to={`${base}/advisor`}>Tư vấn chọn máy</Link>
        </EmptyState>
      )}
    </Dialog>
  );
}
