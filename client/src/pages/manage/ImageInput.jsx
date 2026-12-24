import { ImagePlus, X } from "lucide-react";
import { useId, useState } from "react";
import { ProductImage } from "../../components/ui.jsx";
import { api, shopPath } from "../../lib/api.js";

/** Uploads files straight away and reports their addresses. The form saves only those addresses. */
export function ImageInput({ shop, label, images, onChange, max = 1 }) {
  const id = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  async function upload(files) {
    setPending(true);
    setError(null);
    const uploaded = [];
    try {
      for (const file of [...files].slice(0, max - images.length)) {
        if (file.size > 5 * 1024 * 1024) throw new Error(`${file.name} lớn hơn 5 MB.`);
        uploaded.push((await api(`${shopPath(shop.slug)}/uploads`, { method: "POST", body: file })).url);
      }
    } catch (failure) {
      setError(failure);
    } finally {
      if (uploaded.length) onChange([...images, ...uploaded]);
      setPending(false);
    }
  }
  return (
    <div className="field wide">
      <span id={id}>{label}</span>
      <div className="image-input" role="group" aria-labelledby={id}>
        {images.map((src, index) => (
          <div key={src} className="image-item"><ProductImage src={src} alt={`Ảnh ${index + 1}`} /><button type="button" className="icon-button" onClick={() => onChange(images.filter((entry) => entry !== src))} aria-label={`Bỏ ảnh ${index + 1}`}><X size={14} /></button></div>
        ))}
        {images.length < max && (
          <label className="image-add"><ImagePlus size={22} aria-hidden="true" /><span>{pending ? "Đang tải lên…" : "Tải ảnh lên"}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple={max > 1} disabled={pending} onChange={(event) => { upload(event.target.files); event.target.value = ""; }} />
          </label>
        )}
      </div>
      {error ? <small className="error-text" role="alert">{error.message}</small> : <small>JPG, PNG hoặc WebP, tối đa 5 MB{max > 1 && ". Ảnh đầu tiên là ảnh chính"}.</small>}
    </div>
  );
}
