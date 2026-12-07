import { randomBytes } from "node:crypto";
import path from "node:path";

/**
 * TRUST_PROXY: tin header X-Forwarded-For hay khong.
 * De trong = khong tin (an toan: client khong gia IP de lach bo dem sai mat khau).
 * Chi dat khi truoc backend co reverse proxy (Caddy, nginx...) tu ghi de header nay,
 * vi du "loopback" hoac so bac proxy tin (1).
 */
function parseTrustProxy(v: string | undefined): boolean | number | string {
  if (!v) return false;
  return /^\d+$/.test(v) ? Number(v) : v;
}

/**
 * Khoa bi mat tu bien moi truong. Gia tri mau trong .env.example (ai cung biet) hoac qua ngan
 * bi bo qua, thay bang khoa ngau nhien, de chep nguyen file mau khong tao ra khoa doan duoc.
 */
function secret(name: string): string {
  const v = process.env[name];
  if (v && v.length >= 16 && !/^doi-chuoi/.test(v)) return v;
  if (v) console.warn(`${name} la gia tri mau hoac duoi 16 ky tu: dung khoa ngau nhien (se doi moi lan khoi dong). Hay dat chuoi dai, kho doan.`);
  return randomBytes(32).toString("hex");
}

export const config = {
  port: Number(process.env.BACKEND_PORT ?? 4000),
  /** Mac dinh chi nghe tren may nay: nguoi ngoai phai di qua frontend, khong goi thang duoc backend. */
  host: process.env.BACKEND_HOST ?? "127.0.0.1",
  dataFile: path.resolve(process.env.DATA_FILE ?? "data/state.json"),
  usersFile: path.resolve(process.env.USERS_FILE ?? "data/users.json"),
  /** Khoa ky cookie dang nhap. Neu khong dat thi moi lan khoi dong lai moi nguoi phai dang nhap lai. */
  sessionSecret: secret("SESSION_SECRET"),
  /** Bat khi chay qua HTTPS de cookie chi gui qua ket noi an toan. */
  secureCookie: process.env.SECURE_COOKIE === "1",
  /** Khoa ky ma QR. Neu khong dat thi dung khoa ngau nhien (ma doi khi khoi dong lai). */
  qrSecret: secret("QR_SECRET"),
  /** Cho link demo (/checkin?demo=1) bo qua ma QR. Mac dinh tat, chi bat khi chay thu (=1). */
  allowDemoBypass: process.env.ALLOW_DEMO_BYPASS === "1",
  /** Cho nut "Khoi phuc du lieu mau" xoa het su kien. Mac dinh tat, chi bat khi chay thu (=1). */
  allowDemoReset: process.env.ALLOW_DEMO_RESET === "1",
  /** Chi can khi trinh duyet goi thang backend thay vi qua /api cua frontend. */
  corsOrigin: process.env.CORS_ORIGIN ?? "",
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY),
};
