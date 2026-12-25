import { useState } from "react";
import { BrandMark, ErrorNote, Field } from "../../components/ui.jsx";
import { api, formValues, shopPath } from "../../lib/api.js";
import { useAction } from "../../lib/hooks.js";
import { useSession, useToast } from "../../lib/session.jsx";
import { readableOn } from "../../lib/shop.jsx";
import { ImageInput } from "./ImageInput.jsx";

const swatches = ["#4f46e5", "#2563eb", "#0f766e", "#15803d", "#b45309", "#e11d48", "#7c3aed", "#1f2937"];

export function ShopSettings({ shop, onShopChange }) {
  const { config } = useSession();
  const toast = useToast();
  const [accent, setAccent] = useState(shop.accent);
  const [name, setName] = useState(shop.name);
  const [logo, setLogo] = useState([shop.logo_url].filter(Boolean));
  const details = shop.public_details ?? {};
  const payment = shop.payment_details ?? {};
  const { run, pending, error } = useAction(async ({ description, bank_bin, account_number, account_name, ...values }) => {
    const { header_message, contact_email, contact_phone, contact_address, opening_hours, social_url } = values;
    await api(shopPath(shop.slug), {
      method: "PATCH",
      body: {
        name, description, accent, logo_url: logo[0] ?? "",
        public_details: { header_message, contact_email, contact_phone, contact_address, opening_hours, social_url },
        payment_details: { bank_bin, account_number, account_name }
      }
    });
    toast("Đã lưu cửa hàng.");
    onShopChange();
  });
  return (
    <form className="stack settings" onSubmit={(event) => { event.preventDefault(); run(formValues(event.currentTarget)); }}>
      <div className="page-heading"><h1 className="page-title">Cửa hàng</h1><button type="submit" className="button primary" disabled={pending}>Lưu thay đổi</button></div>
      <ErrorNote error={error} />
      <section className="panel stack">
        <h2>Thương hiệu</h2>
        <div className="brand-preview" role="group" style={{ "--brand": accent, "--on-brand": readableOn(accent) }} aria-label="Xem trước thương hiệu"><p className="brand"><BrandMark key={logo[0]} shop={{ name, logo_url: logo[0] }} /><span>{name || "Tên cửa hàng"}</span></p><span className="button primary" aria-hidden="true">Đặt hàng</span></div>
        <div className="form-grid">
          <Field label="Tên cửa hàng" wide><input value={name} maxLength={100} required onChange={(event) => setName(event.target.value)} /></Field>
          <div className="field wide"><span>Màu thương hiệu</span>
            <div className="swatches">
              {swatches.map((color) => <button key={color} type="button" style={{ background: color }} aria-label={`Chọn màu ${color}`} aria-pressed={accent === color} onClick={() => setAccent(color)} />)}
              <input type="color" value={accent} onChange={(event) => setAccent(event.target.value)} aria-label="Màu tùy chọn" />
            </div>
          </div>
          <Field label="Mô tả" wide><textarea name="description" defaultValue={shop.description} maxLength={500} /></Field>
          <ImageInput shop={shop} label="Logo" images={logo} onChange={setLogo} />
          <Field label="Thông báo đầu trang" wide><input name="header_message" defaultValue={details.header_message} maxLength={140} placeholder="Ưu đãi, thông báo giao hàng hoặc lời chào" /></Field>
        </div>
      </section>
      <section className="panel stack">
        <h2>Nhận chuyển khoản</h2>
        <p className="muted">Khách quét mã VietQR có sẵn số tiền và mã đơn. Để trống số tài khoản nếu chỉ thu tiền khi giao hàng.</p>
        <div className="form-grid">
          <Field label="Ngân hàng"><select name="bank_bin" key={config.banks.length} defaultValue={payment.bank_bin ?? ""}><option value="">Chọn ngân hàng</option>{config.banks.map(({ bin, name: bank }) => <option key={bin} value={bin}>{bank}</option>)}</select></Field>
          <Field label="Số tài khoản"><input name="account_number" defaultValue={payment.account_number} maxLength={19} pattern="[A-Za-z0-9]{4,19}" autoComplete="off" /></Field>
          <Field label="Chủ tài khoản" wide><input name="account_name" defaultValue={payment.account_name} maxLength={60} autoComplete="off" /></Field>
        </div>
      </section>
      <section className="panel stack">
        <h2>Liên hệ</h2>
        <div className="form-grid">
          <Field label="Hotline"><input name="contact_phone" type="tel" defaultValue={details.contact_phone} maxLength={32} /></Field>
          <Field label="Email"><input name="contact_email" type="email" defaultValue={details.contact_email} maxLength={100} /></Field>
          <Field label="Địa chỉ" wide><textarea name="contact_address" defaultValue={details.contact_address} maxLength={300} /></Field>
          <Field label="Giờ mở cửa"><input name="opening_hours" defaultValue={details.opening_hours} maxLength={140} /></Field>
          <Field label="Mạng xã hội"><input name="social_url" type="url" defaultValue={details.social_url} maxLength={500} placeholder="https://" /></Field>
        </div>
      </section>
    </form>
  );
}
