import express, { type NextFunction, type Request, type Response } from "express";
import { config } from "./config.js";
import * as store from "./store.js";
import { currentToken, isTokenValid } from "./token.js";
import { actorOf, adminOnly, createUser, deleteUser, listUsers, login, logout, me, staff, updateUser } from "./auth.js";
import type { DemoState, Fixture, FixtureType, HonorTurn, SeatGroup, SeatMode, SeatType, Student } from "./domain/types.js";
import { cleanSections } from "./domain/layout.js";
import { normalizeName } from "./domain/text.js";
import { makeLimiter } from "./limit.js";

const app = express();
app.disable("x-powered-by");
// X-Forwarded-For do client tu dat duoc va Next chuyen nguyen xi sang day, nen mac dinh khong tin.
// Chi tin khi truoc backend co reverse proxy tu ghi de header nay (xem TRUST_PROXY trong .env.example).
app.set("trust proxy", config.trustProxy);

app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  // du lieu co ten, MSSV: khong cho trinh duyet hay proxy luu lai (route anh tu dat cache rieng)
  res.setHeader("Cache-Control", "no-store");
  next();
});

if (config.corsOrigin) {
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", config.corsOrigin);
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
  });
}

// chan thao tac ghi do trang web khac gui toi (CSRF); trinh duyet tu gan Sec-Fetch-Site, khong gia duoc tu JavaScript
app.use((req, res, next) => {
  const safe = req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
  const crossSite = req.headers["sec-fetch-site"] === "cross-site";
  if (!safe && crossSite && !(config.corsOrigin && req.headers.origin === config.corsOrigin)) {
    return res.status(403).json({ error: "Yêu cầu từ trang web khác bị chặn." });
  }
  next();
});

// body nho cho moi duong cong khai (chua dang nhap); body lon (anh, danh sach import) chi nhan sau khi da xac thuc, o router admin
const smallJson = express.json({ limit: "32kb" });
const bigJson = express.json({ limit: "6mb" });
app.use((req, res, next) => (/^\/api\/events\/[^/]+\/admin\//.test(req.path) ? next() : smallJson(req, res, next)));

class BadRequest extends Error {}
const str = (v: unknown, field: string, max = 120) => {
  if (typeof v !== "string" || !v.trim()) throw new BadRequest(`Thiếu ${field}`);
  return v.trim().slice(0, max);
};
const int = (v: unknown, field: string, min: number, max: number) => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new BadRequest(`${field} không hợp lệ`);
  return n;
};
const date = (v: unknown) => {
  const d = str(v, "ngày");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) throw new BadRequest("Ngày không hợp lệ");
  return d;
};
const time = (v: unknown, field: string) => {
  const t = str(v, field);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new BadRequest(`${field} không hợp lệ`);
  return t;
};
const param = (req: Request, name: string) => String(req.params[name]);
/** Ma su kien cua request hien tai (da kiem tra ton tai). */
const eidOf = (res: Response) => res.locals.eid as string;

/** Mo luong Server-Sent Events, tra ve ham gui du lieu. */
function sse(req: Request, res: Response, onClose: () => void) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  const ping = setInterval(() => res.write(": ping\n\n"), 20_000);
  req.on("close", () => {
    clearInterval(ping);
    onClose();
  });
  return (data: unknown) => res.write(`data: ${JSON.stringify(data)}\n\n`);
}

// ---------- health ----------
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// ---------- dang nhap BTC ----------
app.post("/api/auth/login", login);
app.post("/api/auth/logout", logout);
app.get("/api/auth/me", me);

// tai khoan BTC: chi admin xem, them, sua, xoa
app.get("/api/users", adminOnly, listUsers);
app.post("/api/users", adminOnly, createUser);
app.patch("/api/users/:username", adminOnly, updateUser);
app.delete("/api/users/:username", adminOnly, deleteUser);

// ---------- danh sach su kien: chi BTC (trang chu can dang nhap) ----------
app.get("/api/events", staff, (_req, res) => res.json(store.listEvents()));

/** Danh sach su kien truc tiep: gui lai moi khi co su kien thay doi. */
app.get("/api/events/stream", staff, (req, res) => {
  let off = () => {};
  const send = sse(req, res, () => off());
  send(store.listEvents());
  off = store.onChange(() => send(store.listEvents()));
});

function eventBody(b: Record<string, unknown>) {
  const start = time(b.start, "Giờ bắt đầu");
  const end = time(b.end, "Giờ kết thúc");
  if (end <= start) throw new BadRequest("Giờ kết thúc phải sau giờ bắt đầu");
  return { name: str(b.name, "tên sự kiện"), hall: str(b.hall, "hội trường"), date: date(b.date), start, end };
}

app.post("/api/events", adminOnly, (req, res) => {
  const b = req.body ?? {};
  const seatMode = (b.seatMode === "assigned" ? "assigned" : "choose") as SeatMode;
  const id = store.createEvent(
    { ...eventBody(b), seatMode, zones: int(b.zones, "Số khu", 1, 8), rows: int(b.rows, "Số hàng", 1, 15), seatsPerRow: int(b.seatsPerRow, "Ghế/hàng", 2, 16) },
    actorOf(res),
  );
  res.status(201).json({ id });
});

app.post("/api/demo/reset", adminOnly, (_req, res) => {
  // xoa sach moi su kien: tat mac dinh, chi bat khi chay thu (ALLOW_DEMO_RESET=1)
  if (!config.allowDemoReset) return res.status(403).json({ error: "Chức năng này đã tắt trên máy chủ. Đặt ALLOW_DEMO_RESET=1 trong backend/.env nếu thật sự cần." });
  store.resetDemo();
  res.json({ ok: true });
});

// ---------- mot su kien: /api/events/:eid/... ----------
const ev = express.Router({ mergeParams: true });
app.use(
  "/api/events/:eid",
  (req, res, next) => {
    const eid = param(req, "eid");
    if (!store.hasEvent(eid)) return res.status(404).json({ error: "Không tìm thấy sự kiện" });
    res.locals.eid = eid;
    next();
  },
  ev,
);

ev.patch("/", adminOnly, (req, res) => {
  const b = req.body ?? {};
  const cur = store.getState(eidOf(res)).event;
  store.updateEventInfo(eidOf(res), eventBody({ ...cur, ...b }), actorOf(res));
  res.json({ ok: true });
});
ev.delete("/", adminOnly, (_req, res) => {
  store.deleteEvent(eidOf(res));
  res.json({ ok: true });
});

ev.get("/state", staff, (_req, res) => res.json(store.getState(eidOf(res))));
ev.get("/public/state", (_req, res) => res.json(store.publicView(store.getState(eidOf(res)))));

/** Gui toan bo trang thai su kien khi ket noi va sau moi thay doi. scope=admin can dang nhap. */
ev.get(
  "/stream",
  (req, res, next) => (req.query.scope === "admin" ? staff(req, res, next) : next()),
  (req, res) => {
    const eid = eidOf(res);
    const view = req.query.scope === "admin" ? (s: DemoState) => s : store.publicView;
    let off = () => {};
    const send = sse(req, res, () => off());
    send(view(store.getState(eid)));
    off = store.onChange((changed) => {
      if (changed !== eid) return;
      if (store.hasEvent(eid)) send(view(store.getState(eid)));
      else res.end(); // su kien vua bi xoa
    });
  },
);

// anh sinh vien: chi BTC da dang nhap
ev.get("/photos/:mssv", staff, (req, res) => {
  const file = store.photoPath(eidOf(res), param(req, "mssv"));
  if (!file) return res.status(404).json({ error: "Không có ảnh" });
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.type("jpeg").sendFile(file);
});
// man hinh vinh danh: anh nguoi thu i cua luot dang chieu, het chieu la khong xem duoc
ev.get("/stage-photo/:i", (req, res) => {
  const i = Number(param(req, "i"));
  const file = Number.isInteger(i) && i >= 0 ? store.stagePhotoPath(eidOf(res), i) : null;
  if (!file) return res.status(404).json({ error: "Không có ảnh" });
  res.setHeader("Cache-Control", "no-store");
  res.type("jpeg").sendFile(file);
});

// anh nen man hinh vinh danh: cong khai vi man hinh san khau khong dang nhap
ev.get("/honor-bg", (_req, res) => {
  const file = store.honorBgPath(eidOf(res));
  if (!file) return res.status(404).json({ error: "Chưa có ảnh nền" });
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.type("jpeg").sendFile(file);
});

ev.get("/honor-logo", (_req, res) => {
  const file = store.honorLogoPath(eidOf(res));
  if (!file) return res.status(404).json({ error: "Chưa có logo" });
  res.setHeader("Cache-Control", "public, max-age=86400");
  res.type("png").sendFile(file);
});

// ma QR (man hinh trinh chieu): chi BTC da dang nhap moi lay duoc ma,
// sinh vien chi co ma khi quet QR tai hoi truong
ev.get("/qr", staff, (_req, res) => {
  const { event, settings } = store.getState(eidOf(res));
  if (!settings.rotatingQr) return res.json({ enabled: false, rotateSeconds: settings.rotateSeconds });
  res.json({ enabled: true, rotateSeconds: settings.rotateSeconds, serverNow: Date.now(), ...currentToken(event.id, settings.rotateSeconds) });
});

// ---------- sinh vien ----------
// chong do ho ten: dem lan nhap sai tren server (bo dem tren dien thoai xoa duoc)
const byMssv = makeLimiter(5, 10, 5); // sai 5 lan voi mot MSSV trong 10 phut: khoa MSSV do 5 phut
const byIp = makeLimiter(20, 10, 10); // sai 20 lan tu mot may trong 10 phut: khoa may do 10 phut
const selfReg = makeLimiter(3, 60, 60); // mot may tu dang ky toi da 3 nguoi moi gio
const ipKey = (req: Request) => `ip:${req.ip}`;

/** Tra loi cho sinh vien khong kem email: ai biet MSSV + ho ten cung goi duoc, khong nen nhan lai email. */
function noEmail<T>(r: T): T {
  const s = (r as { student?: Student }).student;
  if (!s) return r;
  const { email: _email, ...student } = s;
  return { ...r, student } as T;
}
const mssvKey = (eid: string, mssv: string) => `${eid}:${mssv}`;

/** Thoi diem het khoa neu may hoac MSSV dang bi khoa. */
function lockedUntil(req: Request, eid: string, mssv: string) {
  return Math.max(byIp.lockedUntil(ipKey(req)) ?? 0, byMssv.lockedUntil(mssvKey(eid, mssv)) ?? 0) || null;
}
function recordFail(req: Request, eid: string, mssv: string) {
  byIp.hit(ipKey(req));
  byMssv.hit(mssvKey(eid, mssv));
}

ev.post("/checkin", (req, res) => {
  const eid = eidOf(res);
  const mssv = str(req.body?.mssv, "MSSV");
  const name = str(req.body?.name, "họ tên");
  const { event, settings } = store.getState(eid);
  const bypass = config.allowDemoBypass && req.body?.demo === true;
  if (settings.rotatingQr && !bypass && !isTokenValid(event.id, settings.rotateSeconds, String(req.body?.token ?? ""))) {
    return res.json({ kind: "expired" });
  }
  const until = lockedUntil(req, eid, mssv);
  if (until) return res.json({ kind: "locked", until });
  // chua co trong danh sach ma su kien cho tu dang ky: gioi han so nguoi moi may them duoc
  const registering = !store.findStudent(eid, mssv, name) && !!settings.allowSelfRegister;
  if (registering) {
    const u = selfReg.lockedUntil(ipKey(req));
    if (u) return res.json({ kind: "locked", until: u });
  }
  const r = store.studentCheckIn(eid, mssv, name);
  if (r.kind === "notfound") recordFail(req, eid, mssv);
  else {
    byMssv.reset(mssvKey(eid, mssv));
    if (registering) selfReg.hit(ipKey(req));
  }
  res.json(noEmail(r));
});

/** Giu ghe phai kem MSSV + ho ten dung, giong nhu check-in; sai cung bi dem nhu check-in. */
function student(req: Request, res: Response) {
  const eid = eidOf(res);
  const mssv = str(req.body?.mssv, "MSSV");
  if (lockedUntil(req, eid, mssv)) throw new BadRequest("Nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.");
  const s = store.findStudent(eid, mssv, str(req.body?.name, "họ tên"));
  if (!s) {
    recordFail(req, eid, mssv);
    throw new BadRequest("Không tìm thấy sinh viên");
  }
  return s;
}
ev.post("/holds", (req, res) => res.json(store.holdSeat(eidOf(res), student(req, res).mssv, str(req.body?.key, "ghế"))));
ev.post("/holds/release", (req, res) => {
  store.releaseHold(eidOf(res), student(req, res).mssv);
  res.json({ ok: true });
});
ev.post("/holds/confirm", (req, res) => res.json(noEmail(store.confirmSeat(eidOf(res), student(req, res).mssv, str(req.body?.key, "ghế")))));

// ---------- admin / le tan: phai dang nhap, le tan chi duoc check-in thu cong ----------
const admin = express.Router({ mergeParams: true });
admin.use(staff);
admin.use(bigJson); // sau xac thuc: chi nguoi da dang nhap moi gui duoc body lon
ev.use("/admin", admin);

admin.post("/checkins/:mssv", (req, res) => res.json(store.manualCheckIn(eidOf(res), param(req, "mssv"), actorOf(res))));

// chieu / chuyen luot vinh danh: admin va le tan deu dieu khien duoc khi dien ra buoi le
admin.put("/honor-live", (req, res) => {
  const id = req.body?.id;
  if (id !== null && typeof id !== "string") throw new BadRequest("Lượt vinh danh không hợp lệ");
  const error = store.setHonorLive(eidOf(res), id, actorOf(res));
  if (error) return res.status(400).json({ error });
  res.json({ ok: true });
});

// tu day tro xuong chi admin
admin.use(adminOnly);

admin.delete("/checkins/:mssv", (req, res) => {
  store.undoCheckIn(eidOf(res), param(req, "mssv"), actorOf(res));
  res.json({ ok: true });
});

admin.put("/students/:mssv/seat", (req, res) => {
  const b = req.body ?? {};
  const error = store.changeSeat(eidOf(res), param(req, "mssv"), str(b.zone, "khu"), int(b.row, "Hàng", 1, 99), int(b.seat, "Ghế", 1, 99), actorOf(res));
  res.json({ error });
});

admin.put("/students", (req, res) => {
  const list = req.body?.students;
  if (!Array.isArray(list)) throw new BadRequest("Thiếu danh sách sinh viên");
  const students: Student[] = list.map((x: Student, i: number) => {
    const mssv = str(x?.mssv, `MSSV dòng ${i + 1}`);
    const name = str(x?.name, `họ tên dòng ${i + 1}`);
    const seated = x.zone && x.row && x.seat;
    return {
      mssv,
      name,
      ...(x.unit ? { unit: String(x.unit) } : {}),
      ...(x.email ? { email: String(x.email) } : {}),
      ...(seated ? { zone: String(x.zone), row: int(x.row, "Hàng", 1, 99), seat: int(x.seat, "Ghế", 1, 99) } : {}),
    };
  });
  if (new Set(students.map((s) => s.mssv)).size !== students.length) throw new BadRequest("Trùng MSSV trong danh sách");
  store.replaceStudents(eidOf(res), students, actorOf(res));
  res.json({ ok: true, count: students.length });
});

const SEAT_TYPES: (SeatType | "normal")[] = ["normal", "vip", "blocked"];
admin.put("/seat-types", (req, res) => {
  const { keys, type } = req.body ?? {};
  if (!Array.isArray(keys) || !keys.every((k) => typeof k === "string")) throw new BadRequest("Thiếu danh sách ghế");
  if (!SEAT_TYPES.includes(type)) throw new BadRequest("Loại ghế không hợp lệ");
  store.setSeatTypes(eidOf(res), keys, type, actorOf(res));
  res.json({ ok: true });
});

admin.put("/seat-mode", (req, res) => {
  const mode = req.body?.seatMode as SeatMode;
  if (mode !== "assigned" && mode !== "choose") throw new BadRequest("Chế độ ghế không hợp lệ");
  store.setSeatMode(eidOf(res), mode, actorOf(res));
  res.json({ ok: true });
});

admin.patch("/settings", (req, res) => {
  const b = req.body ?? {};
  const patch: Partial<DemoState["settings"]> = {};
  if (typeof b.rotatingQr === "boolean") patch.rotatingQr = b.rotatingQr;
  if (typeof b.allowSelfRegister === "boolean") patch.allowSelfRegister = b.allowSelfRegister;
  if (b.rotateSeconds !== undefined) patch.rotateSeconds = int(b.rotateSeconds, "Thời gian đổi mã", 10, 600);
  if (typeof b.honorShowMap === "boolean") patch.honorShowMap = b.honorShowMap;
  if (b.honorDim !== undefined) patch.honorDim = int(b.honorDim, "Độ tối lớp phủ", 0, 90);
  if (b.honorLogoScale !== undefined) patch.honorLogoScale = int(b.honorLogoScale, "Cỡ logo sự kiện", 40, 250);
  if (b.honorSchoolLogoScale !== undefined) patch.honorSchoolLogoScale = int(b.honorSchoolLogoScale, "Cỡ logo trường", 40, 250);
  if (typeof b.honorKicker === "string") patch.honorKicker = b.honorKicker.trim().slice(0, 40);
  for (const k of ["honorText", "honorAccent"] as const) {
    if (b[k] === undefined) continue;
    if (typeof b[k] !== "string" || !/^#[0-9a-fA-F]{6}$/.test(b[k])) throw new BadRequest("Màu không hợp lệ");
    patch[k] = b[k].toLowerCase();
  }
  store.updateSettings(eidOf(res), patch);
  res.json({ ok: true });
});

admin.patch("/event", (req, res) => {
  const b = req.body ?? {};
  const patch: { holdMinutes?: number; lateAfterMinutes?: number } = {};
  if (b.holdMinutes !== undefined) patch.holdMinutes = int(b.holdMinutes, "Thời gian giữ ghế", 1, 60);
  if (b.lateAfterMinutes !== undefined) patch.lateAfterMinutes = int(b.lateAfterMinutes, "Mốc đến muộn", 0, 240);
  store.updateEvent(eidOf(res), patch, actorOf(res));
  res.json({ ok: true });
});

admin.put("/layout/sections", (req, res) => {
  const r = cleanSections(req.body?.sections);
  if ("error" in r) throw new BadRequest(r.error);
  const moves: store.Moves = {};
  for (const [id, m] of Object.entries((req.body?.moves ?? {}) as Record<string, { dx: unknown; dy: unknown }>)) {
    const dx = Number(m?.dx);
    const dy = Number(m?.dy);
    if (Number.isInteger(dx) && Number.isInteger(dy)) moves[id] = { dx, dy };
  }
  res.json(store.updateSections(eidOf(res), r.sections, moves, actorOf(res)));
});

// anh nhan duoi dang data URL JPEG (trinh duyet da thu nho truoc khi gui)
admin.put("/students/:mssv/photo", (req, res) => {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data ?? ""));
  if (!m) throw new BadRequest("Ảnh phải là JPEG");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > 3 * 1024 * 1024) throw new BadRequest("Ảnh tối đa 3 MB");
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) throw new BadRequest("File không phải ảnh JPEG");
  const error = store.savePhoto(eidOf(res), param(req, "mssv"), buf, actorOf(res));
  if (error) return res.status(404).json({ error });
  res.json({ ok: true });
});
// anh nen vinh danh: trinh duyet da doi sang JPEG 1920px truoc khi gui
admin.put("/honor-bg", (req, res) => {
  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data ?? ""));
  if (!m) throw new BadRequest("Ảnh phải là JPEG");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > 4 * 1024 * 1024) throw new BadRequest("Ảnh nền tối đa 4 MB");
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) throw new BadRequest("File không phải ảnh JPEG");
  store.saveHonorBg(eidOf(res), buf, actorOf(res));
  res.json({ ok: true });
});
// logo chuong trinh: PNG de giu nen trong suot
admin.put("/honor-logo", (req, res) => {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.data ?? ""));
  if (!m) throw new BadRequest("Logo phải là PNG");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > 2 * 1024 * 1024) throw new BadRequest("Logo tối đa 2 MB");
  if (buf.subarray(0, 4).toString("hex") !== "89504e47") throw new BadRequest("File không phải ảnh PNG");
  store.saveHonorLogo(eidOf(res), buf, actorOf(res));
  res.json({ ok: true });
});
admin.delete("/honor-logo", (_req, res) => {
  store.removeHonorLogo(eidOf(res), actorOf(res));
  res.json({ ok: true });
});
admin.delete("/honor-bg", (_req, res) => {
  store.removeHonorBg(eidOf(res), actorOf(res));
  res.json({ ok: true });
});
admin.delete("/students/:mssv/photo", (req, res) => {
  store.removePhoto(eidOf(res), param(req, "mssv"), actorOf(res));
  res.json({ ok: true });
});

admin.put("/honors", (req, res) => {
  const list = req.body?.honors;
  if (!Array.isArray(list) || list.length > 300) throw new BadRequest("Danh sách vinh danh không hợp lệ");
  const ids = new Set<string>();
  const honors: HonorTurn[] = list.map((t: Partial<HonorTurn>) => {
    const id = str(t?.id, "mã lượt", 40);
    if (ids.has(id)) throw new BadRequest("Trùng mã lượt vinh danh");
    ids.add(id);
    const title = str(t?.title, "tên danh hiệu", 120);
    const note = typeof t?.note === "string" && t.note.trim() ? t.note.trim().slice(0, 300) : undefined;
    if (!Array.isArray(t?.mssv) || t.mssv.length === 0) throw new BadRequest(`Lượt "${title}" chưa có sinh viên`);
    if (t.mssv.length > 60) throw new BadRequest(`Lượt "${title}" tối đa 60 sinh viên`);
    const mssv = [...new Set(t.mssv.map((m) => String(m).trim()).filter(Boolean))];
    return { id, title, note, mssv };
  });
  store.setHonors(eidOf(res), honors, actorOf(res));
  res.json({ ok: true });
});

admin.put("/groups", (req, res) => {
  const list = req.body?.groups;
  if (!Array.isArray(list) || list.length > 60) throw new BadRequest("Danh sách nhóm không hợp lệ");
  const seen = new Set<string>();
  const groups: SeatGroup[] = list.map((g: Partial<SeatGroup>) => {
    const name = str(g?.name, "tên nhóm").slice(0, 80);
    const norm = normalizeName(name);
    if (seen.has(norm)) throw new BadRequest(`Trùng tên nhóm ${name}`);
    seen.add(norm);
    const color = /^#[0-9a-f]{6}$/i.test(String(g?.color)) ? String(g.color) : "#2f6fdf";
    return { id: str(g?.id, "mã nhóm").slice(0, 40), name, color };
  });
  store.setGroups(eidOf(res), groups, actorOf(res));
  res.json({ ok: true });
});

admin.put("/seat-groups", (req, res) => {
  const { keys, group } = req.body ?? {};
  if (!Array.isArray(keys) || !keys.every((k) => typeof k === "string")) throw new BadRequest("Thiếu danh sách ghế");
  if (group !== null && typeof group !== "string") throw new BadRequest("Nhóm không hợp lệ");
  res.json({ error: store.setSeatGroups(eidOf(res), keys, group, actorOf(res)) });
});

admin.post("/auto-assign", (_req, res) => res.json(store.autoAssign(eidOf(res), actorOf(res))));

const FIXTURE_TYPES: FixtureType[] = ["stage", "wall", "exit", "toilet", "door", "desk"];
function fixturePatch(b: Partial<Fixture>): Partial<Fixture> {
  const p: Partial<Fixture> = {};
  for (const k of ["x", "y", "w", "h"] as const) if (b[k] !== undefined) p[k] = Number(b[k]);
  if ("label" in b) p.label = b.label ? String(b.label).slice(0, 60) : undefined;
  if (Object.values(p).some((v) => typeof v === "number" && !Number.isFinite(v))) throw new BadRequest("Tọa độ không hợp lệ");
  return p;
}
admin.post("/layout/fixtures", (req, res) => {
  const f = req.body?.fixture as Fixture;
  if (!FIXTURE_TYPES.includes(f?.type)) throw new BadRequest("Loại vật thể không hợp lệ");
  store.addFixture(eidOf(res), { id: str(f.id, "id"), type: f.type, x: 0, y: 0, w: 0, h: 0, ...fixturePatch(f) }, actorOf(res));
  res.json({ ok: true });
});
admin.patch("/layout/fixtures/:id", (req, res) => {
  store.updateFixture(eidOf(res), param(req, "id"), fixturePatch(req.body ?? {}));
  res.json({ ok: true });
});
admin.delete("/layout/fixtures/:id", (req, res) => {
  store.removeFixture(eidOf(res), param(req, "id"), actorOf(res));
  res.json({ ok: true });
});

app.use("/api", (_req, res) => res.status(404).json({ error: "Không có API này" }));
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof BadRequest) return res.status(400).json({ error: err.message });
  if (err instanceof store.NotFound) return res.status(404).json({ error: err.message });
  // loi cua bo doc body (JSON sai cu phap, qua lon...) la loi cua nguoi gui, khong phai loi may chu
  const status = (err as { status?: number })?.status;
  if (status && status >= 400 && status < 500) return res.status(status).json({ error: status === 413 ? "Dữ liệu gửi lên quá lớn." : "Yêu cầu không hợp lệ." });
  console.error(err);
  res.status(500).json({ error: "Lỗi máy chủ" });
});

app.listen(config.port, config.host, () => {
  console.log(`Backend chạy ở http://${config.host}:${config.port} · dữ liệu: ${config.dataFile}`);
  if (!process.env.QR_SECRET) console.log("QR_SECRET chưa đặt: dùng khóa ngẫu nhiên, mã QR đổi khi khởi động lại.");
});
