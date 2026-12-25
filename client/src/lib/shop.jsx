import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { api, shopPath } from "./api.js";
import { useStoredState } from "./hooks.js";
import { useSession, useToast } from "./session.jsx";

const ShopContext = createContext(null);
/** The current store, its cart, comparison list and favorites. Null outside /shop/:slug. */
export const useShop = () => use(ShopContext);

export const MAX_COMPARE = 3;
const emptyCart = { items: [], coupon: null, key: null };

/** White or near-black, whichever reads better on the shop's color. */
export function readableOn(hex) {
  const [r, g, b] = [1, 3, 5].map((index) => {
    const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.058 ? "#ffffff" : "#14151a";
}

function useBrandColor(accent) {
  useEffect(() => {
    if (!accent) return;
    const { style } = document.documentElement;
    style.setProperty("--brand", accent);
    style.setProperty("--on-brand", readableOn(accent));
    return () => {
      style.removeProperty("--brand");
      style.removeProperty("--on-brand");
    };
  }, [accent]);
}

export function ShopProvider({ shop, children }) {
  const { slug } = shop;
  const base = `/shop/${slug}`;
  const { user } = useSession();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [cart, setCart] = useStoredState(`wls:cart:${slug}`, emptyCart);
  const [compare, setCompare] = useStoredState(`wls:compare:${slug}`, []);
  const [favorites, setFavorites] = useState({});
  const [cartOpen, setCartOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const refreshing = useRef(null);
  useBrandColor(shop.accent);

  // Any change to the basket is a new order, so the idempotency key is dropped with it.
  const updateItems = useCallback((change) => setCart((previous) => ({ ...previous, key: null, items: change(previous.items) })), [setCart]);

  const addToCart = useCallback((product, quantity = 1, { open = true } = {}) => {
    const current = cart.items.find((item) => item.product.id === product.id)?.quantity ?? 0;
    if (current + quantity > Math.min(product.stock, 99)) {
      toast(product.stock ? `Chỉ còn ${product.stock} máy, giỏ hàng đã có ${current}.` : "Sản phẩm đã hết hàng.", { error: true });
      return false;
    }
    updateItems((items) => current
      ? items.map((item) => item.product.id === product.id ? { product, quantity: item.quantity + quantity } : item)
      : [...items, { product, quantity }]);
    if (open) setCartOpen(true);
    return true;
  }, [cart.items, toast, updateItems]);

  const setQuantity = useCallback((id, quantity) => updateItems((items) => quantity < 1
    ? items.filter((item) => item.product.id !== id)
    : items.map((item) => item.product.id === id ? { ...item, quantity: Math.min(quantity, 99) } : item)), [updateItems]);

  /** Replaces saved prices and stock with current ones; products that were hidden become unavailable. */
  const refreshCart = useCallback(async () => {
    const ids = cart.items.map(({ product }) => product.id);
    if (!ids.length) return;
    const request = {};
    refreshing.current = request;
    const { products } = await api(`${shopPath(slug)}/products?ids=${ids.join(",")}`);
    if (refreshing.current !== request) return;
    const latest = new Map(products.map((product) => [product.id, product]));
    setCart((previous) => ({
      ...previous,
      items: previous.items.map((item) => ({ ...item, product: latest.get(item.product.id) ?? { ...item.product, stock: 0 } }))
    }));
  }, [cart.items, setCart, slug]);

  const toggleCompare = useCallback((id) => {
    if (compare.includes(id)) return setCompare(compare.filter((entry) => entry !== id));
    if (compare.length >= MAX_COMPARE) return toast(`Bạn có thể so sánh tối đa ${MAX_COMPARE} laptop.`, { error: true });
    setCompare([...compare, id]);
  }, [compare, setCompare, toast]);

  const isFavorite = useCallback((product) => favorites[product.id] ?? Boolean(product.favorite), [favorites]);
  const toggleFavorite = useCallback(async (product) => {
    if (!user) return navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    const saved = favorites[product.id] ?? Boolean(product.favorite);
    setFavorites((previous) => ({ ...previous, [product.id]: !saved }));
    try {
      await api(`${shopPath(slug)}/products/${product.id}/favorite`, { method: saved ? "DELETE" : "PUT" });
      toast(saved ? "Đã bỏ khỏi yêu thích." : "Đã lưu vào yêu thích.");
    } catch (error) {
      setFavorites((previous) => ({ ...previous, [product.id]: saved }));
      toast(error.message, { error: true });
    }
  }, [favorites, location, navigate, slug, toast, user]);

  const value = useMemo(() => ({
    shop, base, cart, setCart, addToCart, setQuantity, refreshCart, compare, setCompare, toggleCompare,
    isFavorite, toggleFavorite, cartOpen, setCartOpen, chatOpen, setChatOpen,
    subtotal: cart.items.reduce((sum, { product, quantity }) => sum + product.price * quantity, 0),
    cartCount: cart.items.reduce((sum, { quantity }) => sum + quantity, 0)
  }), [shop, base, cart, setCart, addToCart, setQuantity, refreshCart, compare, setCompare, toggleCompare, isFavorite, toggleFavorite, cartOpen, chatOpen]);
  return <ShopContext value={value}>{children}</ShopContext>;
}
