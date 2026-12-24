class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function text(value, label, { min = 1, max } = {}) {
  const result = typeof value === "string" ? value.trim() : "";
  if (result.length < min || result.length > max || (value != null && typeof value !== "string")) {
    throw new HttpError(400, `${label} phải có từ ${min} đến ${max} ký tự.`);
  }
  return result;
}

function integer(value, label, min, max) {
  const validString = typeof value === "string" && /^\d+$/.test(value);
  const result = validString || typeof value === "number" ? Number(value) : NaN;
  if (!Number.isSafeInteger(result) || result < min || result > max) {
    throw new HttpError(400, `${label} phải là số nguyên từ ${min} đến ${max}.`);
  }
  return result;
}

function optionalInteger(value, label, min, max) {
  return value == null || value === "" ? null : integer(value, label, min, max);
}

function optionalDecimal(value, label, min, max) {
  if (value == null || value === "") return null;
  const result = Number(value);
  if (!["string", "number"].includes(typeof value) || !Number.isFinite(result) || result < min || result > max) {
    throw new HttpError(400, `${label} phải là số từ ${min} đến ${max}.`);
  }
  return result;
}

function id(value) {
  return integer(value, "Mã", 1, 4294967295);
}

function email(value) {
  const result = text(value, "Email", { max: 100 }).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) {
    throw new HttpError(400, "Email không hợp lệ.");
  }
  return result;
}

function imageUrl(value) {
  const result = text(value, "Đường dẫn ảnh", { min: 0, max: 1024 });
  if (!result) return null;
  if (/^\/assets\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.(?:avif|jpe?g|png|webp)(?:#[a-z0-9-]+)?$/i.test(result)) return result;
  if (/^\/uploads\/[a-f0-9-]{36}\.(?:jpg|png|webp)$/.test(result)) return result;

  try {
    const url = new URL(result);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return result;
  } catch {
    // Return the same validation error for an invalid URL or unsupported protocol.
  }
  throw new HttpError(400, "Hãy nhập URL HTTP, HTTPS hoặc đường dẫn ảnh trong /assets/.");
}

module.exports = { HttpError, text, integer, optionalInteger, optionalDecimal, id, email, imageUrl };
