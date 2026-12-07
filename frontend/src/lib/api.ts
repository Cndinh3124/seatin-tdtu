/**
 * Dia chi backend. Mac dinh trinh duyet goi /api cua chinh frontend, next.config.ts
 * chuyen tiep sang backend (BACKEND_URL), nen dien thoai trong LAN chi can dia chi
 * frontend. Dat NEXT_PUBLIC_API_URL neu muon goi thang backend (khi do dat
 * CORS_ORIGIN o backend).
 */
const BASE = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "") + "/api";

export class ApiError extends Error {}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(BASE + path, {
    method,
    credentials: "include", // gui cookie dang nhap ca khi goi thang backend
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data?.error ?? `Lỗi máy chủ (${res.status})`);
  return data as T;
}

export const api = {
  url: (path: string) => BASE + path,
  get: <T>(path: string) => request<T>("GET", path),
  post: <T = unknown>(path: string, body: unknown) => request<T>("POST", path, body),
  put: <T = unknown>(path: string, body: unknown) => request<T>("PUT", path, body),
  patch: <T = unknown>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: <T = unknown>(path: string, body?: unknown) => request<T>("DELETE", path, body),
};
