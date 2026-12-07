import fs from "node:fs";
import { createHmac } from "node:crypto";
import path from "node:path";
import { config } from "./config.js";
import type { CheckIn, DemoState, EventInfo, Fixture, HonorTurn, SeatGroup, SeatMode, SeatType, Seated, Section, StageView, Student } from "./domain/types.js";
import { hasSeat, seatKey } from "./domain/types.js";
import { groupOf, seatAllowedFor, seatAt, seatsOf } from "./domain/hall.js";
import { defaultLayout, upgradeLayout } from "./domain/layout.js";
import { createSeed } from "./domain/seed.js";
import { normalizeName } from "./domain/text.js";

/**
 * Nguon du lieu duy nhat cua tat ca su kien. Giu trong bo nho va ghi ra file JSON
 * sau moi thay doi; moi thay doi duoc day toi cac man hinh dang ket noi (/api/.../stream).
 * Moi su kien co danh sach sinh vien, so do, check-in va nhat ky rieng.
 * Khi len ban chinh thuc thay load()/save() bang MySQL.
 */
type Db = { version: 3; events: DemoState[] };

// ---- sao luu va gioi han ----
const BACKUP_KEEP = 60; // so ban sao luu giu lai
const BACKUP_EVERY_MS = 10 * 60_000; // trong luc dang co thay doi, sao luu toi da 10 phut mot lan
const AUDIT_MAX = 5000; // nhat ky moi su kien giu toi da bay nhieu dong (moi nhat truoc)
const SELF_REGISTER_MAX = 1000; // so sinh vien tu dang ky toi da moi su kien
let lastBackup = 0;

let db: Db = load();
const listeners = new Set<(eid: string) => void>();

export class NotFound extends Error {}

/** Bo sung truong moi cho su kien luu bang ban cu (so do theo o, nhom ghe). */
function upgrade(s: DemoState): DemoState {
  return { ...s, layout: upgradeLayout(s.layout), groups: s.groups ?? [], seatGroups: s.seatGroups ?? {} };
}

function load(): Db {
  lockDownDataFiles();
  snapshot("start"); // chup ban cu truoc khi doc / nang cap, de luc nao cung quay lai duoc
  const db = loadRaw();
  const old = db.events.some((e) => !Array.isArray(e.layout?.sections) || !e.groups || !e.seatGroups);
  return old ? persist({ ...db, events: db.events.map(upgrade) }) : db;
}

function loadRaw(): Db {
  let text: string;
  try {
    text = fs.readFileSync(config.dataFile, "utf8");
  } catch (e) {
    // chi khi chua co file (lan dau chay) moi tao du lieu mau; loi doc khac thi dung han
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    return persist({ version: 3, events: [createSeed()] });
  }
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    // khong ghi de bang du lieu mau: file hong thi de nguyen de nguoi van hanh sua hoac khoi phuc
    throw new Error(`${config.dataFile} bi hong (${(e as Error).message}). Khong tu ghi de de tranh mat du lieu: sua file hoac chep ban moi nhat trong ${backupDir()} de lai.`);
  }
  if (parsed?.version === 3 && Array.isArray(parsed.events)) return parsed as Db;
  // ban cu chi co mot su kien: dua vao danh sach
  if (parsed?.version === 2) return persist({ version: 3, events: [parsed as DemoState] });
  if (parsed?.version === 1) {
    // v1 chua co che do ghe: giu du lieu, coi nhu BTC da xep het
    const up: DemoState = { ...parsed, version: 2, event: { ...parsed.event, seatMode: "assigned", holdMinutes: 5 }, seatTypes: {}, holds: {} };
    return persist({ version: 3, events: [up] });
  }
  throw new Error(`${config.dataFile}: khong nhan ra phien ban du lieu, khong tu ghi de.`);
}

function persist(next: Db) {
  fs.mkdirSync(path.dirname(config.dataFile), { recursive: true, mode: 0o700 });
  // ghi file tam, fsync roi doi ten: mat dien hay loi giua chung khong de lai file cut
  const tmp = `${config.dataFile}.tmp`;
  const fd = fs.openSync(tmp, "w", 0o600);
  try {
    fs.fchmodSync(fd, 0o600);
    fs.writeFileSync(fd, JSON.stringify(next));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, config.dataFile);
  return next;
}

function backupDir() {
  return path.join(path.dirname(config.dataFile), "backups");
}

/** Chep file du lieu hien tai vao data/backups truoc khi bi thay doi; giu BACKUP_KEEP ban moi nhat. */
function snapshot(reason: string) {
  try {
    if (!fs.existsSync(config.dataFile)) return;
    const dir = backupDir();
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const files = fs.readdirSync(dir).filter((f) => /^state-.*\.json$/.test(f)).sort();
    lastBackup = Date.now();
    // giong het ban gan nhat thi khong chep them (vd server tu khoi dong lai nhieu lan khi dang phat trien)
    const newest = files.at(-1);
    if (newest && fs.readFileSync(path.join(dir, newest)).equals(fs.readFileSync(config.dataFile))) return;
    const dest = path.join(dir, `state-${new Date().toISOString().replace(/[:.]/g, "-")}-${reason}.json`);
    fs.copyFileSync(config.dataFile, dest);
    fs.chmodSync(dest, 0o600);
    for (const f of files.slice(0, Math.max(0, files.length + 1 - BACKUP_KEEP))) fs.rmSync(path.join(dir, f), { force: true });
  } catch (e) {
    console.error("Khong sao luu duoc du lieu:", e);
  }
}

/** Dua file du lieu, anh va ban sao luu ve quyen chi chu so huu doc duoc (chua ten, MSSV, email, anh sinh vien). */
function lockDownDataFiles() {
  const root = path.dirname(config.dataFile);
  const walk = (p: string) => {
    const st = fs.lstatSync(p);
    if (st.isSymbolicLink()) return;
    fs.chmodSync(p, st.isDirectory() ? 0o700 : 0o600);
    if (st.isDirectory()) for (const f of fs.readdirSync(p)) walk(path.join(p, f));
  };
  for (const p of [config.dataFile, config.usersFile, path.join(root, "photos"), path.join(root, "backups")]) {
    try {
      walk(p);
    } catch {} // chua ton tai hoac khong doi duoc quyen thi bo qua
  }
}

function commit(next: Db, eid: string) {
  if (Date.now() - lastBackup > BACKUP_EVERY_MS) snapshot("auto");
  db = persist(next);
  listeners.forEach((l) => l(eid));
}

function get(eid: string) {
  const s = db.events.find((e) => e.event.id === eid);
  if (!s) throw new NotFound("Không tìm thấy sự kiện");
  return s;
}

function set(eid: string, next: DemoState) {
  // nhat ky moi nhat nam dau: cat bot dong cu de file khong phinh mai
  const bounded = next.audit.length > AUDIT_MAX ? { ...next, audit: next.audit.slice(0, AUDIT_MAX) } : next;
  commit({ ...db, events: db.events.map((e) => (e.event.id === eid ? bounded : e)) }, eid);
}

/** Luot check-in cua MSSV; chi tinh khoa so huu, de MSSV nhu "toString" khong trung ten ham co san cua object. */
const checkinOf = (s: DemoState, mssv: string): CheckIn | undefined => (Object.hasOwn(s.checkins, mssv) ? s.checkins[mssv] : undefined);

export function hasEvent(eid: string) {
  return db.events.some((e) => e.event.id === eid);
}

export function getState(eid: string) {
  return get(eid);
}

/** Bao khi su kien eid thay doi (ke ca tao moi / xoa). */
export function onChange(cb: (eid: string) => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/**
 * Ma an danh thay cho MSSV trong du lieu cong khai: co dinh theo su kien de dem so nguoi,
 * biet ghe nao co nguoi, nhung khong suy nguoc ra MSSV (khong biet nguoi ngoi canh la ai).
 */
export function publicTag(eid: string, mssv: string) {
  return "~" + createHmac("sha256", config.qrSecret).update(`tag:${eid}:${mssv}`).digest("base64url").slice(0, 12);
}

/** Du lieu cho dien thoai sinh vien va man hinh QR: chi biet ghe nao co nguoi, khong co MSSV, ten, email, nhat ky. */
export function publicView(s: DemoState): DemoState {
  const tag = (mssv: string) => publicTag(s.event.id, mssv);
  return {
    ...s,
    students: s.students.map(({ mssv, zone, row, seat }) => ({ mssv: tag(mssv), name: "", zone, row, seat })),
    checkins: Object.fromEntries(Object.entries(s.checkins).map(([k, c]) => [tag(k), { mssv: tag(c.mssv), at: c.at, method: c.method }])),
    holds: Object.fromEntries(Object.entries(s.holds ?? {}).map(([k, h]) => [k, { ...h, mssv: tag(h.mssv) }])),
    audit: [],
    // danh sach vinh danh chua chieu thi khong lo ra ngoai, chi gui luot dang chieu
    honors: [],
    photos: {},
    stage: stageOf(s),
  };
}

/** Noi dung luot vinh danh dang chieu: ten, MSSV, lop / khoa va ghe (chi nguoi dang chieu). */
export function stageOf(s: DemoState): StageView | null {
  const list = s.honors ?? [];
  const i = list.findIndex((t) => t.id === s.honorLive);
  if (i < 0) return null;
  const t = list[i];
  // chi gui nguoi cua luot dang chieu; anh lay theo thu tu nguoi trong luot (/stage-photo/:i)
  const people = stagePeople(s).map((st) => ({ name: st.name, mssv: st.mssv, unit: st.unit, zone: st.zone, row: st.row, seat: st.seat, photo: s.photos?.[st.mssv] }));
  return { turnId: t.id, index: i + 1, total: list.length, title: t.title, note: t.note, people };
}

/** Sinh vien cua luot dang chieu, dung thu tu tren man hinh. */
function stagePeople(s: DemoState): Student[] {
  const t = (s.honors ?? []).find((x) => x.id === s.honorLive);
  if (!t) return [];
  const byMssv = new Map(s.students.map((x) => [x.mssv, x]));
  return t.mssv.flatMap((m) => byMssv.get(m) ?? []);
}

function now() {
  return new Date().toISOString();
}

export type CheckInResult =
  | { kind: "ok"; student: Seated; checkin: CheckIn }
  | { kind: "already"; student: Student; checkin: CheckIn }
  | { kind: "choose"; student: Student; tag: string } // chua co ghe, su kien cho sinh vien tu chon; tag: ma an danh cua chinh sinh vien trong du lieu cong khai
  | { kind: "noseat"; student: Student } // chua co ghe, BTC chua xep
  | { kind: "notfound"; message?: string };

export function findStudent(eid: string, mssv: string, name: string) {
  return get(eid).students.find((x) => x.mssv === mssv.trim() && normalizeName(x.name) === normalizeName(name));
}

/** Sinh vien tu dang ky luon duoc tu chon ghe trong, ke ca khi BTC xep ghe san cho nguoi trong danh sach. */
function canChoose(s: DemoState, student: Student) {
  return s.event.seatMode === "choose" || !!student.selfRegistered;
}

const MSSV_RE = /^[A-Z0-9]{8,10}$/i;

/**
 * Them sinh vien ngoai danh sach khi su kien cho tu dang ky.
 * MSSV da co trong danh sach ma ho ten khac thi khong them (tranh mao danh).
 */
function selfRegister(eid: string, mssv: string, name: string): { student: Student } | { message: string } {
  const s = get(eid);
  const cleanName = name.trim().replace(/\s+/g, " ");
  if (s.students.some((x) => x.mssv === mssv)) return { message: "MSSV này đã có trong danh sách nhưng họ tên không khớp. Kiểm tra lại họ tên đầy đủ." };
  if (!MSSV_RE.test(mssv)) return { message: "MSSV phải gồm 8 đến 10 chữ số hoặc chữ cái." };
  if (cleanName.split(" ").length < 2 || !/\p{L}/u.test(cleanName)) return { message: "Nhập họ và tên đầy đủ." };
  // chan nhet hang loat sinh vien gia vao du lieu qua cua tu dang ky
  if (s.students.filter((x) => x.selfRegistered).length >= SELF_REGISTER_MAX) return { message: "Sự kiện đã nhận đủ số lượt đăng ký tại chỗ. Vui lòng gặp ban tổ chức." };
  const student: Student = { mssv, name: cleanName, selfRegistered: true };
  set(eid, {
    ...s,
    students: [...s.students, student],
    audit: [{ at: now(), actor: cleanName, action: "Sinh viên tự đăng ký", detail: `${student.mssv} – ${cleanName}` }, ...s.audit],
  });
  return { student };
}

export function studentCheckIn(eid: string, mssv: string, name: string): CheckInResult {
  let student = findStudent(eid, mssv, name);
  if (!student) {
    if (!get(eid).settings.allowSelfRegister) return { kind: "notfound" };
    const r = selfRegister(eid, mssv.trim(), name);
    if ("message" in r) return { kind: "notfound", message: r.message };
    student = r.student;
  }
  const s = get(eid);
  const existing = checkinOf(s, student.mssv);
  if (existing) return { kind: "already", student, checkin: existing };
  if (!hasSeat(student)) return canChoose(s, student) ? { kind: "choose", student, tag: publicTag(eid, student.mssv) } : { kind: "noseat", student };
  const checkin: CheckIn = { mssv: student.mssv, at: now(), method: "qr" };
  set(eid, { ...s, checkins: { ...s.checkins, [student.mssv]: checkin } });
  return { kind: "ok", student, checkin };
}

// ---- tinh trang ghe, giu ghe va tu chon ghe ----

export function activeHolds(s: DemoState, at = Date.now()) {
  return Object.fromEntries(Object.entries(s.holds ?? {}).filter(([, h]) => h.until > at));
}

export type SeatState = "free" | "vip" | "blocked" | "taken" | "held";
export function seatState(s: DemoState, key: string, forMssv?: string, at = Date.now()): SeatState {
  const t = s.seatTypes?.[key];
  if (t === "blocked") return "blocked";
  if (s.students.some((x) => hasSeat(x) && seatKey(x) === key && x.mssv !== forMssv)) return "taken";
  const h = s.holds?.[key];
  if (h && h.until > at && h.mssv !== forMssv) return "held";
  if (t === "vip") return "vip";
  return "free";
}

function seatExists(s: DemoState, key: string) {
  return !!seatAt(s.layout, key);
}

function groupError(s: DemoState, key: string, student: Student) {
  if (seatAllowedFor(s, key, student)) return null;
  const g = s.groups.find((x) => x.id === s.seatGroups[key]);
  return `Ghế này dành cho ${g?.name ?? "nhóm khác"}. Vui lòng chọn ghế của khoa bạn hoặc ghế chưa tô màu.`;
}

const CONFLICT = "Ghế này vừa có người khác chọn, vui lòng chọn ghế khác.";

/**
 * Giu ghe cho sinh vien trong luc xac nhan. Doi sang ghe khac van giu han cu de
 * khong the keo dai thoi gian bang cach nhay ghe.
 */
export function holdSeat(eid: string, mssv: string, key: string): { until: number } | { error: string } {
  const s = get(eid);
  const who = s.students.find((x) => x.mssv === mssv);
  if (!who || !canChoose(s, who)) return { error: "Sự kiện này không cho sinh viên tự chọn ghế." };
  if (!seatExists(s, key)) return { error: "Ghế không tồn tại." };
  const ge = who && groupError(s, key, who);
  if (ge) return { error: ge };
  const st = seatState(s, key, mssv);
  if (st !== "free") return { error: st === "vip" ? "Ghế khách mời, sinh viên không chọn được." : CONFLICT };
  const at = Date.now();
  const holds = activeHolds(s, at);
  const prev = Object.entries(holds).find(([, h]) => h.mssv === mssv);
  const until = prev ? prev[1].until : at + s.event.holdMinutes * 60_000;
  if (prev) delete holds[prev[0]];
  holds[key] = { mssv, until };
  set(eid, { ...s, holds });
  return { until };
}

export function releaseHold(eid: string, mssv: string) {
  const s = get(eid);
  const holds = Object.fromEntries(Object.entries(s.holds ?? {}).filter(([, h]) => h.mssv !== mssv));
  if (Object.keys(holds).length !== Object.keys(s.holds ?? {}).length) set(eid, { ...s, holds });
}

/** Xac nhan ghe dang giu: xep ghe va ghi check-in trong mot buoc. */
export function confirmSeat(eid: string, mssv: string, key: string): CheckInResult | { kind: "conflict"; message: string } {
  const s = get(eid);
  const h = s.holds?.[key];
  const student = s.students.find((x) => x.mssv === mssv);
  if (!student) return { kind: "notfound" };
  const done = checkinOf(s, mssv);
  if (done) return { kind: "already", student, checkin: done };
  if (!h || h.mssv !== mssv || h.until <= Date.now()) return { kind: "conflict", message: "Hết thời gian giữ ghế. Vui lòng chọn lại." };
  if (seatState(s, key, mssv) !== "free") return { kind: "conflict", message: CONFLICT };
  const ge = groupError(s, key, student);
  if (ge) return { kind: "conflict", message: ge };
  const [zone, row, seat] = key.split("-");
  const seated: Seated = { ...student, zone, row: +row, seat: +seat };
  const checkin: CheckIn = { mssv, at: now(), method: "qr" };
  const holds = { ...s.holds };
  delete holds[key];
  set(eid, {
    ...s,
    students: s.students.map((x) => (x.mssv === mssv ? seated : x)),
    checkins: { ...s.checkins, [mssv]: checkin },
    holds,
    audit: [{ at: now(), actor: seated.name, action: "Tự chọn ghế", detail: `${mssv} → ${zone}-${row}-${seat}` }, ...s.audit],
  });
  return { kind: "ok", student: seated, checkin };
}

// ---- admin / le tan ----

export function setSeatTypes(eid: string, keys: string[], type: SeatType | "normal", by: string) {
  const s = get(eid);
  const seatTypes = { ...s.seatTypes };
  for (const k of keys) {
    if (type === "normal") delete seatTypes[k];
    else seatTypes[k] = type;
  }
  const label = { normal: "Ghế thường", vip: "Ghế khách mời", blocked: "Khóa ghế" }[type];
  set(eid, {
    ...s,
    seatTypes,
    audit: [{ at: now(), actor: by, action: label, detail: `${keys.length} ghế: ${keys.slice(0, 6).join(", ")}${keys.length > 6 ? "…" : ""}` }, ...s.audit],
  });
}

export function setSeatMode(eid: string, seatMode: SeatMode, by: string) {
  const s = get(eid);
  set(eid, {
    ...s,
    event: { ...s.event, seatMode },
    holds: seatMode === "assigned" ? {} : s.holds,
    audit: [{ at: now(), actor: by, action: "Đổi chế độ ghế", detail: seatMode === "choose" ? "Sinh viên tự chọn ghế" : "BTC xếp ghế sẵn" }, ...s.audit],
  });
}

export function manualCheckIn(eid: string, mssv: string, by: string): CheckInResult {
  const s = get(eid);
  const student = s.students.find((x) => x.mssv === mssv);
  if (!student) return { kind: "notfound" };
  const existing = checkinOf(s, mssv);
  if (existing) return { kind: "already", student, checkin: existing };
  if (!hasSeat(student)) return { kind: "noseat", student };
  const checkin: CheckIn = { mssv, at: now(), method: "manual", by };
  set(eid, {
    ...s,
    checkins: { ...s.checkins, [mssv]: checkin },
    audit: [{ at: now(), actor: by, action: "Check-in thủ công", detail: `${mssv} – ${student.name}` }, ...s.audit],
  });
  return { kind: "ok", student, checkin };
}

export function undoCheckIn(eid: string, mssv: string, by: string) {
  const s = get(eid);
  if (!checkinOf(s, mssv)) return;
  const rest = { ...s.checkins };
  delete rest[mssv];
  set(eid, { ...s, checkins: rest, audit: [{ at: now(), actor: by, action: "Hủy check-in", detail: mssv }, ...s.audit] });
}

export function changeSeat(eid: string, mssv: string, zone: string, row: number, seat: number, by: string): string | null {
  const s = get(eid);
  const key = seatKey({ zone, row, seat });
  if (!seatExists(s, key)) return "Ghế không tồn tại.";
  const taken = s.students.find((x) => x.zone === zone && x.row === row && x.seat === seat && x.mssv !== mssv);
  if (taken) return `Ghế này đã có ${taken.name} (${taken.mssv}).`;
  if (s.seatTypes?.[key] === "blocked") return "Ghế này đang bị khóa.";
  const h = s.holds?.[key];
  if (h && h.until > Date.now() && h.mssv !== mssv) return "Ghế này đang được một sinh viên giữ.";
  const before = s.students.find((x) => x.mssv === mssv);
  if (!before) return "Không tìm thấy sinh viên.";
  const from = hasSeat(before) ? `${before.zone}-${before.row}-${before.seat}` : "chưa có ghế";
  set(eid, {
    ...s,
    students: s.students.map((x) => (x.mssv === mssv ? { ...x, zone, row, seat } : x)),
    audit: [{ at: now(), actor: by, action: hasSeat(before) ? "Đổi ghế" : "Xếp ghế", detail: `${mssv}: ${from} → ${zone}-${row}-${seat}` }, ...s.audit],
  });
  return null;
}

export function replaceStudents(eid: string, students: Student[], by: string) {
  snapshot("import"); // import xoa het check-in cu, nen chup truoc
  const s = get(eid);
  set(eid, {
    ...s,
    students,
    checkins: {},
    holds: {},
    audit: [{ at: now(), actor: by, action: "Import danh sách", detail: `${students.length} sinh viên, 0 lỗi` }, ...s.audit],
  });
}

export function updateSettings(eid: string, patch: Partial<DemoState["settings"]>) {
  const s = get(eid);
  set(eid, { ...s, settings: { ...s.settings, ...patch } });
}

/** Xoa het su kien, tao lai mot su kien mau. */
export function resetDemo() {
  snapshot("reset");
  const seed = createSeed();
  commit({ version: 3, events: [seed] }, seed.event.id);
}

export function updateEvent(eid: string, patch: Partial<Pick<DemoState["event"], "holdMinutes" | "lateAfterMinutes">>, by: string) {
  const s = get(eid);
  set(eid, {
    ...s,
    event: { ...s.event, ...patch },
    audit: [{ at: now(), actor: by, action: "Cài đặt sự kiện", detail: Object.entries(patch).map(([k, v]) => `${k}=${v}`).join(", ") }, ...s.audit],
  });
}

// ---- trinh tao so do ----

export type Moves = Record<string, { dx: number; dy: number }>;

/**
 * Luu cac khu ghe moi. Ghe di theo vi tri that: khu doi ten, them ghe phia truoc
 * hay di chuyen khu thi sinh vien, loai ghe, nhom ghe van o dung cho ngoi cu
 * (so ghe co the doi). moves: khu nao da di chuyen bao nhieu o trong trinh ve.
 * Tu choi neu xoa mat ghe dang co nguoi ngoi hoac dang giu.
 */
export function updateSections(eid: string, sections: Section[], moves: Moves, by: string): { error: string | null; renumbered?: number } {
  const s = get(eid);
  const next = { ...s.layout, sections };
  const newByCell = new Map(seatsOf(next).map((c) => [`${c.section.id}@${c.cx},${c.cy}`, c.key]));
  const map = new Map<string, string>();
  for (const c of seatsOf(s.layout)) {
    const m = moves[c.section.id] ?? { dx: 0, dy: 0 };
    const nk = newByCell.get(`${c.section.id}@${c.cx + m.dx},${c.cy + m.dy}`);
    if (nk) map.set(c.key, nk);
  }
  // ma ghe khong co trong so do cu thi giu nguyen
  const remap = (k: string) => (seatAt(s.layout, k) ? map.get(k) : k);
  const lost = s.students.filter(hasSeat).filter((x) => !remap(seatKey(x)));
  if (lost.length)
    return {
      error: `${lost.length} sinh viên đang ngồi ở ghế bị xóa (ví dụ ${lost[0].name}, ghế ${seatKey(lost[0])}). Đổi ghế cho họ trước.`,
    };
  const activeLost = Object.entries(activeHolds(s)).filter(([k]) => !remap(k));
  if (activeLost.length) return { error: "Có sinh viên đang giữ ghế ở phần bị xóa. Đợi vài phút rồi lưu lại." };
  let renumbered = 0;
  const students = s.students.map((x) => {
    if (!hasSeat(x)) return x;
    const nk = remap(seatKey(x))!;
    if (nk === seatKey(x)) return x;
    renumbered++;
    const [zone, row, seat] = nk.split("-");
    return { ...x, zone, row: +row, seat: +seat };
  });
  const moveKeys = <T,>(rec: Record<string, T>) =>
    Object.fromEntries(Object.entries(rec).flatMap(([k, v]) => {
      const nk = remap(k);
      return nk ? [[nk, v]] : [];
    })) as Record<string, T>;
  const total = seatsOf(next).length;
  set(eid, {
    ...s,
    layout: next,
    students,
    seatTypes: moveKeys(s.seatTypes ?? {}),
    seatGroups: moveKeys(s.seatGroups ?? {}),
    holds: moveKeys(activeHolds(s)),
    audit: [
      {
        at: now(),
        actor: by,
        action: "Sửa sơ đồ ghế",
        detail: `${sections.length} khu, ${total} ghế${renumbered ? `, ${renumbered} sinh viên đổi số ghế theo chỗ ngồi cũ` : ""}`,
      },
      ...s.audit,
    ],
  });
  return { error: null, renumbered };
}

// ---- vinh danh ----

/** Thay toan bo danh sach luot vinh danh. Luot dang chieu bi xoa thi man hinh ve trang thai cho. */
export function setHonors(eid: string, honors: HonorTurn[], by: string) {
  const s = get(eid);
  const known = new Set(s.students.map((x) => x.mssv));
  const clean = honors.map((t) => ({ ...t, mssv: t.mssv.filter((m) => known.has(m)) }));
  const live = clean.some((t) => t.id === s.honorLive) ? s.honorLive : null;
  set(eid, {
    ...s,
    honors: clean,
    honorLive: live,
    audit: [{ at: now(), actor: by, action: "Sửa danh sách vinh danh", detail: `${clean.length} lượt` }, ...s.audit],
  });
}

/** Chieu mot luot len man hinh vinh danh (null de tat). */
export function setHonorLive(eid: string, id: string | null, by: string): string | null {
  const s = get(eid);
  if (id && !(s.honors ?? []).some((t) => t.id === id)) return "Không tìm thấy lượt vinh danh này.";
  if ((s.honorLive ?? null) === id) return null;
  const t = (s.honors ?? []).find((x) => x.id === id);
  set(eid, {
    ...s,
    honorLive: id,
    audit: [{ at: now(), actor: by, action: id ? "Chiếu vinh danh" : "Tắt màn hình vinh danh", detail: t?.title ?? "" }, ...s.audit],
  });
  return null;
}

// ---- anh sinh vien (dung cho man hinh vinh danh) ----

const photoDir = (eid: string) => path.join(path.dirname(config.dataFile), "photos", eid);
/** Ten file an toan tu MSSV: chi giu chu, so, gach ngang, gach duoi. */
const photoFile = (eid: string, mssv: string) => path.join(photoDir(eid), `${mssv.replace(/[^A-Za-z0-9_-]/g, "_")}.jpg`);

/** Ghi file anh voi quyen chi chu so huu doc duoc, thu muc cung vay. */
function writePrivate(file: string, data: Buffer) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, data, { mode: 0o600 });
  fs.chmodSync(file, 0o600);
}

export function savePhoto(eid: string, mssv: string, jpeg: Buffer, by: string): string | null {
  const s = get(eid);
  const st = s.students.find((x) => x.mssv === mssv);
  if (!st) return "Không tìm thấy sinh viên.";
  writePrivate(photoFile(eid, mssv), jpeg);
  set(eid, {
    ...s,
    photos: { ...s.photos, [mssv]: Date.now() },
    audit: [{ at: now(), actor: by, action: "Tải ảnh sinh viên", detail: `${st.name} (${mssv})` }, ...s.audit],
  });
  return null;
}

export function removePhoto(eid: string, mssv: string, by: string) {
  const s = get(eid);
  fs.rmSync(photoFile(eid, mssv), { force: true });
  const { [mssv]: _gone, ...photos } = s.photos ?? {};
  set(eid, { ...s, photos, audit: [{ at: now(), actor: by, action: "Xóa ảnh sinh viên", detail: mssv }, ...s.audit] });
}

/** Duong dan file anh neu sinh vien co anh, null neu chua co. */
export function photoPath(eid: string, mssv: string): string | null {
  const s = get(eid);
  if (!s.photos?.[mssv]) return null;
  const f = photoFile(eid, mssv);
  return fs.existsSync(f) ? f : null;
}

/** Anh cua nguoi thu i trong luot dang chieu (cho man hinh vinh danh, khong can dang nhap). */
export function stagePhotoPath(eid: string, i: number): string | null {
  const st = stagePeople(get(eid))[i];
  return st ? photoPath(eid, st.mssv) : null;
}

// ---- anh nen man hinh vinh danh ----

const honorBgFile = (eid: string) => path.join(photoDir(eid), "honor.bg.jpg") // co dau cham nen khong trung voi anh sinh vien;

export function saveHonorBg(eid: string, jpeg: Buffer, by: string) {
  const s = get(eid);
  writePrivate(honorBgFile(eid), jpeg);
  set(eid, { ...s, honorBg: Date.now(), audit: [{ at: now(), actor: by, action: "Tải ảnh nền vinh danh", detail: "" }, ...s.audit] });
}

export function removeHonorBg(eid: string, by: string) {
  const s = get(eid);
  fs.rmSync(honorBgFile(eid), { force: true });
  const { honorBg: _gone, ...rest } = s;
  set(eid, { ...rest, audit: [{ at: now(), actor: by, action: "Bỏ ảnh nền vinh danh", detail: "" }, ...s.audit] });
}

export function honorBgPath(eid: string): string | null {
  if (!get(eid).honorBg) return null;
  const f = honorBgFile(eid);
  return fs.existsSync(f) ? f : null;
}

const honorLogoFile = (eid: string) => path.join(photoDir(eid), "honor.logo.png");

export function saveHonorLogo(eid: string, png: Buffer, by: string) {
  const s = get(eid);
  writePrivate(honorLogoFile(eid), png);
  set(eid, { ...s, honorLogo: Date.now(), audit: [{ at: now(), actor: by, action: "Tải logo vinh danh", detail: "" }, ...s.audit] });
}

export function removeHonorLogo(eid: string, by: string) {
  const s = get(eid);
  fs.rmSync(honorLogoFile(eid), { force: true });
  const { honorLogo: _gone, ...rest } = s;
  set(eid, { ...rest, audit: [{ at: now(), actor: by, action: "Bỏ logo vinh danh", detail: "" }, ...s.audit] });
}

export function honorLogoPath(eid: string): string | null {
  if (!get(eid).honorLogo) return null;
  const f = honorLogoFile(eid);
  return fs.existsSync(f) ? f : null;
}

// ---- nhom ghe theo khoa ----

export function setGroups(eid: string, groups: SeatGroup[], by: string) {
  const s = get(eid);
  const ids = new Set(groups.map((g) => g.id));
  set(eid, {
    ...s,
    groups,
    seatGroups: Object.fromEntries(Object.entries(s.seatGroups).filter(([, g]) => ids.has(g))),
    audit: [{ at: now(), actor: by, action: "Sửa nhóm ghế", detail: groups.map((g) => g.name).join(", ") || "không còn nhóm" }, ...s.audit],
  });
}

/** To (hoac xoa to) cac ghe cho mot nhom. Ghe khong ton tai bi bo qua. */
export function setSeatGroups(eid: string, keys: string[], gid: string | null, by: string) {
  const s = get(eid);
  const g = gid ? s.groups.find((x) => x.id === gid) : null;
  if (gid && !g) return "Nhóm không tồn tại.";
  const seatGroups = { ...s.seatGroups };
  const valid = keys.filter((k) => seatExists(s, k));
  for (const k of valid) {
    if (g) seatGroups[k] = g.id;
    else delete seatGroups[k];
  }
  set(eid, {
    ...s,
    seatGroups,
    audit: [{ at: now(), actor: by, action: g ? `Tô ghế ${g.name}` : "Bỏ tô ghế", detail: `${valid.length} ghế` }, ...s.audit],
  });
  return null;
}

/**
 * Xep sinh vien chua co ghe vao vung ghe cua nhom minh, theo thu tu danh sach va
 * thu tu ghe (khu, hang, ghe). Khong dung toi sinh vien da co ghe.
 */
export function autoAssign(eid: string, by: string) {
  const s = get(eid);
  const holds = activeHolds(s);
  const taken = new Set(s.students.filter(hasSeat).map(seatKey));
  const pool = new Map<string, string[]>();
  for (const c of seatsOf(s.layout)) {
    const gid = s.seatGroups[c.key];
    const t = s.seatTypes?.[c.key];
    if (!gid || taken.has(c.key) || holds[c.key] || t === "blocked" || t === "vip") continue;
    pool.set(gid, [...(pool.get(gid) ?? []), c.key]);
  }
  let assigned = 0;
  const missing = new Map<string, number>();
  const students = s.students.map((x) => {
    if (hasSeat(x)) return x;
    const g = groupOf(s, x);
    if (!g) return x;
    const k = pool.get(g.id)?.shift();
    if (!k) {
      missing.set(g.name, (missing.get(g.name) ?? 0) + 1);
      return x;
    }
    const c = seatAt(s.layout, k)!;
    assigned++;
    return { ...x, zone: c.zone, row: c.row, seat: c.seat };
  });
  const short = [...missing].map(([name, n]) => ({ name, missing: n }));
  if (assigned)
    set(eid, {
      ...s,
      students,
      audit: [{ at: now(), actor: by, action: "Xếp ghế tự động", detail: `${assigned} sinh viên${short.length ? `, thiếu ghế: ${short.map((x) => `${x.name} ${x.missing}`).join(", ")}` : ""}` }, ...s.audit],
    });
  return { assigned, short };
}

export function addFixture(eid: string, f: Fixture, by: string) {
  const s = get(eid);
  set(eid, {
    ...s,
    layout: { ...s.layout, fixtures: [...(s.layout.fixtures ?? []), f] },
    audit: [{ at: now(), actor: by, action: "Thêm vào sơ đồ", detail: f.label ?? f.type }, ...s.audit],
  });
}

export function updateFixture(eid: string, id: string, patch: Partial<Fixture>) {
  const s = get(eid);
  set(eid, { ...s, layout: { ...s.layout, fixtures: (s.layout.fixtures ?? []).map((f) => (f.id === id ? { ...f, ...patch, id } : f)) } });
}

export function removeFixture(eid: string, id: string, by: string) {
  const s = get(eid);
  const f = (s.layout.fixtures ?? []).find((x) => x.id === id);
  set(eid, {
    ...s,
    layout: { ...s.layout, fixtures: (s.layout.fixtures ?? []).filter((x) => x.id !== id) },
    audit: [{ at: now(), actor: by, action: "Xóa khỏi sơ đồ", detail: f?.label ?? f?.type ?? id }, ...s.audit],
  });
}

// ---- danh sach su kien ----

export type EventSummary = Pick<EventInfo, "id" | "name" | "hall" | "date" | "start" | "end"> & { total: number; checked: number };

/** Tom tat cho trang danh sach: sap theo ngay, gio bat dau. */
export function listEvents(): EventSummary[] {
  return db.events
    .map(({ event: e, students, checkins }) => ({
      id: e.id,
      name: e.name,
      hall: e.hall,
      date: e.date,
      start: e.start,
      end: e.end,
      total: students.length,
      checked: Object.keys(checkins).length,
    }))
    .sort((a, b) => `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}

export type EventInput = Pick<EventInfo, "name" | "hall" | "date" | "start" | "end" | "seatMode"> & { zones: number; rows: number; seatsPerRow: number };

/** Ma su kien de doc: ten khong dau + 4 ky tu ngau nhien. */
function newEventId(name: string) {
  const slug = normalizeName(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "su-kien";
  let id: string;
  do id = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  while (hasEvent(id));
  return id;
}

export function createEvent(input: EventInput, by: string): string {
  const id = newEventId(input.name);
  const s: DemoState = {
    version: 2,
    event: {
      id,
      name: input.name,
      hall: input.hall,
      date: input.date,
      start: input.start,
      end: input.end,
      lateAfterMinutes: 15,
      seatMode: input.seatMode,
      holdMinutes: 5,
    },
    layout: defaultLayout(input),
    students: [],
    checkins: {},
    audit: [{ at: now(), actor: by, action: "Tạo sự kiện", detail: input.name }],
    seatTypes: {},
    groups: [],
    seatGroups: {},
    holds: {},
    settings: { rotatingQr: true, rotateSeconds: 30 },
  };
  commit({ ...db, events: [...db.events, s] }, id);
  return id;
}

export type EventInfoPatch = Partial<Pick<EventInfo, "name" | "hall" | "date" | "start" | "end">>;

export function updateEventInfo(eid: string, patch: EventInfoPatch, by: string) {
  const s = get(eid);
  set(eid, {
    ...s,
    event: { ...s.event, ...patch },
    audit: [{ at: now(), actor: by, action: "Sửa thông tin sự kiện", detail: Object.keys(patch).join(", ") }, ...s.audit],
  });
}

export function deleteEvent(eid: string) {
  get(eid);
  snapshot("delete");
  fs.rmSync(photoDir(eid), { recursive: true, force: true });
  commit({ ...db, events: db.events.filter((e) => e.event.id !== eid) }, eid);
}
