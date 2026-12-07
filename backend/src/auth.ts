import fs from "node:fs";
import path from "node:path";
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { config } from "./config.js";
import { makeLimiter } from "./limit.js";

/**
 * Tai khoan Ban to chuc. Le tan cung la nguoi cua BTC, chi khac quyen:
 * - admin: moi thao tac
 * - reception (le tan): xem so lieu, so do, danh sach va check-in thu cong
 */
export type Role = "admin" | "reception";
export type User = { username: string; name: string; role: Role; password: string };
export type SessionUser = Omit<User, "password">;

const SESSION_HOURS = 12;
const COOKIE = "btc_session";
const MAX_FAILS = 5;
const LOCK_MINUTES = 5;
// MAX_FAILS lan sai voi mot tai khoan tu mot may: khoa. Hai bo dem sau khong phu thuoc IP
// (phong khi IP khong tin duoc): tong lan sai cua mot tai khoan, va tong lan sai tu mot IP.
const byUserIp = makeLimiter(MAX_FAILS, 15, LOCK_MINUTES);
const byUser = makeLimiter(10, 15, LOCK_MINUTES);
const byIp = makeLimiter(30, 15, LOCK_MINUTES);

// ---- luu tai khoan ----

function hashPassword(pw: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(pw, salt, 32).toString("hex")}`;
}

function checkPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const want = Buffer.from(hash, "hex");
  const got = scryptSync(pw, salt, want.length);
  return timingSafeEqual(want, got);
}

// bam gia de van ton thoi gian kiem tra khi tai khoan khong ton tai (khong lo ten nao co that)
const DUMMY_HASH = hashPassword(randomBytes(12).toString("hex"));

function loadUsers(): User[] {
  let raw: string;
  try {
    raw = fs.readFileSync(config.usersFile, "utf8");
  } catch (e) {
    // chi khi chua co file (lan dau chay) moi tao tai khoan; loi khac thi dung han, khong ghi de
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return createFirstUsers();
  }
  // file hong (sai cu phap) nem loi thay vi tao lai tai khoan voi mat khau mac dinh
  const users = JSON.parse(raw) as unknown;
  if (!Array.isArray(users)) throw new Error(`${config.usersFile} khong phai danh sach tai khoan`);
  return users as User[];
}

/** Lan dau chay: tao admin va letan. Mat khau lay tu bien moi truong, khong co thi sinh ngau nhien va in ra mot lan. */
function createFirstUsers(): User[] {
  const generated: string[] = [];
  const pick = (name: string, envValue: string | undefined) => {
    if (envValue) return envValue;
    const pw = randomBytes(9).toString("base64url");
    generated.push(`${name} / ${pw}`);
    return pw;
  };
  const users: User[] = [
    { username: "admin", name: "Admin", role: "admin", password: hashPassword(pick("admin", process.env.ADMIN_PASSWORD)) },
    { username: "letan", name: "Lễ tân cửa 1", role: "reception", password: hashPassword(pick("letan", process.env.LETAN_PASSWORD)) },
  ];
  saveUsers(users);
  if (generated.length) {
    console.log("Da tao tai khoan lan dau voi mat khau ngau nhien (chi hien mot lan, hay ghi lai):");
    generated.forEach((g) => console.log(`  ${g}`));
    console.log("Doi mat khau bang: npm run user -- <ten> <mat-khau-moi>");
  }
  return users;
}

function saveUsers(users: User[]) {
  fs.mkdirSync(path.dirname(config.usersFile), { recursive: true, mode: 0o700 });
  // ghi ra file tam roi doi ten, de mat dien giua chung khong lam hong file tai khoan
  const tmp = `${config.usersFile}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(users, null, 2), { mode: 0o600 });
  fs.chmodSync(tmp, 0o600);
  fs.renameSync(tmp, config.usersFile);
}

/** Them hoac cap nhat tai khoan (dung cho lenh npm run user). */
export function upsertUser(username: string, role: Role, password: string, name?: string) {
  const users = loadUsers();
  const old = users.find((u) => u.username === username);
  const next: User = { username, role, name: name ?? old?.name ?? username, password: hashPassword(password) };
  saveUsers(old ? users.map((u) => (u.username === username ? next : u)) : [...users, next]);
  return next;
}

/** Quyen hien tai cua tai khoan, undefined neu chua co (dung cho lenh npm run user). */
export function findUserRole(username: string): Role | undefined {
  return findUser(username)?.role;
}

function findUser(username: string) {
  return loadUsers().find((u) => u.username === username);
}

const publicUser = ({ password: _pw, ...u }: User): SessionUser => u;

// ---- phien dang nhap: cookie ky HMAC, khong luu tren server ----

function sign(data: string) {
  return createHmac("sha256", config.sessionSecret).update(data).digest("base64url");
}

/** Dau van tay cua mat khau hien tai: doi hoac dat lai mat khau thi cac phien cu mat hieu luc. */
const pwVersion = (u: User) => sign(`pw:${u.password}`).slice(0, 12);

function makeSession(user: User) {
  const data = Buffer.from(JSON.stringify({ u: user.username, v: pwVersion(user), exp: Date.now() + SESSION_HOURS * 3600_000 })).toString("base64url");
  return `${data}.${sign(data)}`;
}

function readSession(req: Request): SessionUser | null {
  const raw = (req.headers.cookie ?? "")
    .split(";")
    .map((c) => c.trim().split("="))
    .find(([k]) => k === COOKIE)?.[1];
  if (!raw) return null;
  const [data, sig] = raw.split(".");
  if (!data || !sig) return null;
  const want = Buffer.from(sign(data));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const { u, v, exp } = JSON.parse(Buffer.from(data, "base64url").toString()) as { u: string; v?: string; exp: number };
    if (exp < Date.now()) return null;
    // doc lai tai khoan moi lan de doi quyen / xoa tai khoan / doi mat khau co hieu luc ngay
    const user = findUser(u);
    return user && v === pwVersion(user) ? publicUser(user) : null;
  } catch {
    return null;
  }
}

function cookieAttrs(maxAgeSeconds: number) {
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${config.secureCookie ? "; Secure" : ""}`;
}

// ---- chong do mat khau: khoa tam sau nhieu lan sai ----

export function login(req: Request, res: Response) {
  const username = String(req.body?.username ?? "").trim().toLowerCase().slice(0, 64);
  const password = String(req.body?.password ?? "");
  const user = findUser(username);
  // khoa theo dung ten duoc gui, du co that hay khong: neu tach ten khong ton tai ra mot nhom rieng,
  // viec bi khoa hay khong se cho biet ten nao co that. Bo dem theo IP chan viec tao khoa vo han.
  const buckets = [
    { limiter: byIp, key: `ip:${req.ip}` },
    { limiter: byUser, key: `user:${username}` },
    { limiter: byUserIp, key: `${req.ip}|${username}` },
  ];
  const until = Math.max(...buckets.map((b) => b.limiter.lockedUntil(b.key) ?? 0));
  if (until) {
    return res.status(429).json({ error: `Nhập sai quá nhiều lần. Thử lại sau ${Math.ceil((until - Date.now()) / 60_000)} phút.` });
  }
  // luon bam mot lan du tai khoan co hay khong, de khong suy ra duoc ten nao co that qua do tre
  const ok = checkPassword(password, user?.password ?? DUMMY_HASH) && !!user;
  if (!ok) {
    buckets.forEach((b) => b.limiter.hit(b.key));
    return res.status(401).json({ error: "Sai tên đăng nhập hoặc mật khẩu." });
  }
  byUserIp.reset(`${req.ip}|${username}`);
  byUser.reset(`user:${username}`);
  res.setHeader("Set-Cookie", `${COOKIE}=${makeSession(user)}; ${cookieAttrs(SESSION_HOURS * 3600)}`);
  res.json(publicUser(user));
}

export function logout(_req: Request, res: Response) {
  res.setHeader("Set-Cookie", `${COOKIE}=; ${cookieAttrs(0)}`);
  res.json({ ok: true });
}

export function me(req: Request, res: Response) {
  const user = readSession(req);
  if (!user) return res.status(401).json({ error: "Chưa đăng nhập" });
  res.json(user);
}

/** Chan request neu chua dang nhap hoac khong du quyen. Nguoi dung luu o res.locals.user. */
export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = readSession(req);
    if (!user) return res.status(401).json({ error: "Chưa đăng nhập" });
    if (!roles.includes(user.role)) return res.status(403).json({ error: "Tài khoản của bạn không có quyền làm việc này." });
    res.locals.user = user;
    next();
  };
}

export const staff = requireRole("admin", "reception");
export const adminOnly = requireRole("admin");

/** Ten nguoi thuc hien ghi vao nhat ky, lay tu phien dang nhap. */
export const actorOf = (res: Response) => (res.locals.user as SessionUser).name;

// ---- quan ly tai khoan tu giao dien (chi admin) ----

const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const ROLES: Role[] = ["admin", "reception"];

/** Kiem tra du lieu tai khoan gui len, tra ve cau bao loi hoac null neu hop le. */
function checkInput(b: { username?: string; name?: string; role?: string; password?: string }, creating: boolean) {
  if (creating && !USERNAME_RE.test(b.username ?? "")) return "Tên đăng nhập 3–32 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm, gạch ngang, gạch dưới.";
  if ((creating || b.name !== undefined) && !(b.name ?? "").trim()) return "Nhập tên hiển thị.";
  if ((creating || b.name !== undefined) && (b.name ?? "").trim().length > 60) return "Tên hiển thị tối đa 60 ký tự.";
  if ((creating || b.role !== undefined) && !ROLES.includes(b.role as Role)) return "Quyền không hợp lệ.";
  if ((creating || b.password !== undefined) && (b.password ?? "").length < 8) return "Mật khẩu cần ít nhất 8 ký tự.";
  return null;
}

const adminCount = (users: User[]) => users.filter((u) => u.role === "admin").length;

export function listUsers(_req: Request, res: Response) {
  res.json(loadUsers().map(publicUser));
}

export function createUser(req: Request, res: Response) {
  const b = { ...req.body, username: String(req.body?.username ?? "").trim().toLowerCase() };
  const err = checkInput(b, true);
  if (err) return res.status(400).json({ error: err });
  const users = loadUsers();
  if (users.some((u) => u.username === b.username)) return res.status(409).json({ error: `Tên đăng nhập "${b.username}" đã có.` });
  const user: User = { username: b.username, name: String(b.name).trim(), role: b.role as Role, password: hashPassword(String(b.password)) };
  saveUsers([...users, user]);
  res.status(201).json(publicUser(user));
}

export function updateUser(req: Request, res: Response) {
  const username = String(req.params.username ?? "").toLowerCase();
  const me = res.locals.user as SessionUser;
  const b = req.body ?? {};
  const err = checkInput(b, false);
  if (err) return res.status(400).json({ error: err });
  const users = loadUsers();
  const old = users.find((u) => u.username === username);
  if (!old) return res.status(404).json({ error: "Không tìm thấy tài khoản." });
  if (b.role !== undefined && b.role !== old.role) {
    if (username === me.username) return res.status(400).json({ error: "Không tự đổi quyền của chính mình." });
    if (old.role === "admin" && adminCount(users) <= 1) return res.status(400).json({ error: "Phải còn ít nhất một admin." });
  }
  const next: User = {
    ...old,
    name: b.name !== undefined ? String(b.name).trim() : old.name,
    role: b.role !== undefined ? (b.role as Role) : old.role,
    password: b.password !== undefined ? hashPassword(String(b.password)) : old.password,
  };
  saveUsers(users.map((u) => (u.username === username ? next : u)));
  // tu doi mat khau cua minh: cap lai phien moi de khong bi dang xuat
  if (username === me.username && b.password !== undefined) {
    res.setHeader("Set-Cookie", `${COOKIE}=${makeSession(next)}; ${cookieAttrs(SESSION_HOURS * 3600)}`);
  }
  res.json(publicUser(next));
}

export function deleteUser(req: Request, res: Response) {
  const username = String(req.params.username ?? "").toLowerCase();
  const me = res.locals.user as SessionUser;
  const users = loadUsers();
  const old = users.find((u) => u.username === username);
  if (!old) return res.status(404).json({ error: "Không tìm thấy tài khoản." });
  if (username === me.username) return res.status(400).json({ error: "Không tự xóa tài khoản đang dùng." });
  if (old.role === "admin" && adminCount(users) <= 1) return res.status(400).json({ error: "Phải còn ít nhất một admin." });
  saveUsers(users.filter((u) => u.username !== username));
  res.json({ ok: true });
}
