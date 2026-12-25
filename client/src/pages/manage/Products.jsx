import { Eye, EyeOff, Package, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { Dialog, EmptyState, ErrorNote, Field, Pagination, ProductImage } from "../../components/ui.jsx";
import { api, formValues, shopPath } from "../../lib/api.js";
import { money, specLine } from "../../lib/format.js";
import { useAction, useRequest } from "../../lib/hooks.js";
import { useToast } from "../../lib/session.jsx";
import { ImageInput } from "./ImageInput.jsx";

const numbers = [
  ["ram_gb", "RAM (GB)", { min: 1, max: 1024 }], ["storage_gb", "Ổ cứng (GB)", { min: 1, max: 65536 }],
  ["screen_inch", "Màn hình (inch)", { min: 7, max: 25, step: 0.1 }], ["refresh_hz", "Tần số quét (Hz)", { min: 30, max: 1000 }],
  ["weight_kg", "Trọng lượng (kg)", { min: 0.3, max: 15, step: 0.01 }], ["battery_wh", "Pin (Wh)", { min: 1, max: 300 }]
];

function ProductForm({ shop, product, onSaved }) {
  const [images, setImages] = useState([product?.image_url, ...(product?.images ?? [])].filter(Boolean));
  const { run, pending, error } = useAction(async (values) => {
    const path = `${shopPath(shop.slug)}/products`;
    const body = { ...values, image_url: images[0] ?? "", images: images.slice(1) };
    if (product) await api(`${path}/${product.id}`, { method: "PUT", body: { ...body, version: product.version } });
    else await api(path, { method: "POST", body });
    onSaved();
  });
  const value = (name) => product?.[name] ?? "";
  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); run(formValues(event.currentTarget)); }}>
      <div className="form-grid">
        <Field label="Tên laptop" wide><input name="name" defaultValue={value("name")} maxLength={150} required autoFocus /></Field>
        <Field label="Thương hiệu"><input name="brand" defaultValue={value("brand")} maxLength={75} required /></Field>
        <Field label="Tồn kho"><input name="stock" type="number" min={0} max={1000000} defaultValue={value("stock")} required /></Field>
        <Field label="Giá bán (₫)"><input name="price" type="number" min={1} max={999999999} defaultValue={value("price")} required /></Field>
        <Field label="Giá gốc (₫)" hint="Điền khi đang giảm giá."><input name="compare_at_price" type="number" min={1} max={999999999} defaultValue={value("compare_at_price")} /></Field>
        <ImageInput shop={shop} label="Hình ảnh" images={images} onChange={setImages} max={9} />
      </div>
      <h3>Cấu hình</h3>
      <div className="form-grid">
        <Field label="Vi xử lý"><input name="cpu" defaultValue={value("cpu")} maxLength={80} placeholder="Core Ultra 7 155H" /></Field>
        <Field label="Card đồ họa rời"><input name="gpu" defaultValue={value("gpu")} maxLength={80} placeholder="Để trống nếu dùng đồ họa tích hợp" /></Field>
        {numbers.map(([name, label, limits]) => <Field key={name} label={label}><input name={name} type="number" step={1} {...limits} defaultValue={value(name)} /></Field>)}
        <Field label="Mô tả" wide><textarea name="description" defaultValue={value("description")} maxLength={2000} /></Field>
        <Field label="Thông số khác" wide><textarea name="specifications" defaultValue={value("specifications")} maxLength={2000} /></Field>
      </div>
      <ErrorNote error={error} />
      <div className="dialog-actions"><button type="submit" className="button primary" disabled={pending}>{product ? "Lưu thay đổi" : "Thêm laptop"}</button></div>
    </form>
  );
}

export function Products({ shop }) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const page = params.get("page") ?? "1";
  const q = params.get("q") ?? "";
  // undefined: closed, null: new product, object: product being edited.
  const [editing, setEditing] = useState();
  const path = `${shopPath(shop.slug)}/products`;
  const { data, error, reload } = useRequest(`${path}?${new URLSearchParams({ include: "inactive", q, page })}`);

  async function toggle(product) {
    if (product.active && !confirm(`Ẩn ${product.name} khỏi cửa hàng?`)) return;
    try {
      await api(product.active ? `${path}/${product.id}` : `${path}/${product.id}/restore`, { method: product.active ? "DELETE" : "POST" });
      toast(product.active ? "Đã ẩn sản phẩm." : "Đã hiện lại sản phẩm.");
      reload();
    } catch (failure) {
      toast(failure.message, { error: true });
    }
  }
  return (
    <>
      <div className="page-heading">
        <h1 className="page-title">Sản phẩm</h1>
        <form role="search" className="inline-search" onSubmit={(event) => { event.preventDefault(); const search = formValues(event.currentTarget).q.trim(); setParams(search ? { q: search } : {}); }}>
          <input key={q} type="search" name="q" defaultValue={q} maxLength={100} placeholder="Tên hoặc cấu hình" aria-label="Tìm sản phẩm" />
          <button type="submit" className="button">Tìm</button>
        </form>
        <button type="button" className="button primary" onClick={() => setEditing(null)}><Plus size={17} aria-hidden="true" />Thêm laptop</button>
      </div>
      <ErrorNote error={error} />
      {data?.products.length === 0 && <EmptyState icon={Package} title={q ? "Không tìm thấy sản phẩm" : "Chưa có laptop nào"} />}
      {data?.products.length > 0 && (
        <div className="table-scroll panel flush">
          <table className="data-table">
            <thead><tr><th scope="col">Sản phẩm</th><th scope="col" className="number">Giá</th><th scope="col" className="number">Tồn kho</th><th scope="col" className="number">Đã bán</th><th scope="col"><span className="visually-hidden">Thao tác</span></th></tr></thead>
            <tbody>
              {data.products.map((product) => (
                <tr key={product.id} className={product.active ? "" : "inactive"}>
                  <td><div className="product-cell"><ProductImage src={product.image_url} /><div><strong>{product.name}</strong>{!product.active && <span className="badge">Đã ẩn</span>}<small className="muted">{specLine(product)}</small></div></div></td>
                  <td className="number">{money(product.price)}{product.compare_at_price > product.price && <small className="muted"><s>{money(product.compare_at_price)}</s></small>}</td>
                  <td className={product.stock <= 5 ? "number error-text" : "number"}>{product.stock}</td>
                  <td className="number">{product.sold}</td>
                  <td><div className="row-actions">
                    {Boolean(product.active) && <button type="button" className="icon-button" onClick={() => setEditing(product)} aria-label={`Sửa ${product.name}`}><Pencil size={17} /></button>}
                    <button type="button" className="icon-button" onClick={() => toggle(product)} aria-label={`${product.active ? "Ẩn" : "Hiện lại"} ${product.name}`}>{product.active ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && <Pagination page={data.page} total={data.total} pageSize={data.pageSize} onChange={(next) => setParams({ ...(q && { q }), page: String(next) })} />}
      <Dialog open={editing !== undefined} onClose={() => setEditing(undefined)} title={editing ? "Sửa laptop" : "Thêm laptop"} className="wide">
        <ProductForm shop={shop} product={editing} onSaved={() => { setEditing(undefined); toast("Đã lưu sản phẩm."); reload(); }} />
      </Dialog>
    </>
  );
}
