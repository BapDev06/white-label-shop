export async function api(path, { method = "GET", body, signal } = {}) {
  const options = { method, signal };
  if (body instanceof Blob) {
    options.headers = { "Content-Type": body.type };
    options.body = body;
  } else if (body !== undefined) {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Không thể kết nối máy chủ. Hãy kiểm tra mạng rồi thử lại.");
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok || (response.status !== 204 && data === null)) {
    const error = new Error(data?.message ?? "Không thể tải dữ liệu. Vui lòng thử lại.");
    error.status = response.status;
    throw error;
  }
  return data;
}

export const shopPath = (slug) => `/shops/${encodeURIComponent(slug)}`;
export const formValues = (form) => Object.fromEntries(new FormData(form));
