"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { CheckIn, DemoState, EventInfo, Fixture, HonorTurn, SeatGroup, SeatMode, SeatType, Seated, Section, Student } from "./types";
import { hasSeat, seatKey } from "./types";
import { api } from "./api";

/**
 * Phia frontend cua backend: nhan trang thai su kien qua Server-Sent Events va gui
 * moi thay doi len API. Khong quyet dinh gi o day; backend kiem tra ma QR, trung
 * ghe va luot giu ghe.
 *
 * "public" (dien thoai sinh vien, man hinh QR, trang chu) chi co ghe va so luong;
 * "admin" co ten, email va nhat ky.
 */
type Scope = "public" | "admin";

/** Moi luong SSE (theo duong dan) mot ban du lieu, dung chung cho moi component dang nghe. */
type Stream = { data: unknown; listeners: Set<() => void>; es?: EventSource };
const streams = new Map<string, Stream>();

function stream(path: string) {
  let st = streams.get(path);
  if (!st) streams.set(path, (st = { data: null, listeners: new Set() }));
  return st;
}

function subscribe(path: string, cb: () => void) {
  const st = stream(path);
  st.listeners.add(cb);
  if (!st.es) {
    st.es = new EventSource(api.url(path), { withCredentials: true });
    st.es.onmessage = (e) => {
      st.data = JSON.parse(e.data);
      st.listeners.forEach((l) => l());
    }; // EventSource tu ket noi lai neu backend khoi dong lai
  }
  return () => {
    st.listeners.delete(cb);
    if (st.listeners.size === 0) {
      st.es?.close();
      st.es = undefined;
    }
  };
}

const serverSnap = () => null;
const noop = () => () => {};

function useStream<T>(path: string | null): T | null {
  const sub = useCallback((cb: () => void) => (path ? subscribe(path, cb) : noop()), [path]);
  const snap = useCallback(() => (path ? ((streams.get(path)?.data as T) ?? null) : null), [path]);
  return useSyncExternalStore(sub, snap, serverSnap);
}

const ev = (eid: string) => `/events/${encodeURIComponent(eid)}`;
const statePath = (eid: string, scope: Scope) => `${ev(eid)}/stream?scope=${scope}`;

/** Trang thai mot su kien truc tiep tu backend; null cho toi khi nhan ban dau tien. */
export function useDemo(eid: string | null, scope: Scope = "public"): DemoState | null {
  return useStream<DemoState>(eid ? statePath(eid, scope) : null);
}

export type EventSummary = Pick<EventInfo, "id" | "name" | "hall" | "date" | "start" | "end"> & { total: number; checked: number };

/** Danh sach su kien truc tiep. */
export function useEventList(): EventSummary[] | null {
  return useStream<EventSummary[]>("/events/stream");
}

export type CheckInResult =
  | { kind: "ok"; student: Seated; checkin: CheckIn }
  | { kind: "already"; student: Student; checkin: CheckIn }
  | { kind: "choose"; student: Student; tag: string } // chua co ghe, su kien cho sinh vien tu chon; tag: ma an danh cua chinh sinh vien trong du lieu cong khai
  | { kind: "noseat"; student: Student } // chua co ghe, BTC chua xep
  | { kind: "notfound"; message?: string };

/** Ghi loi request chay nen ma khong lam hong man hinh. */
function quiet(p: Promise<unknown>) {
  p.catch((e) => console.error(e));
}

// ---- ham thuan de ve so do ghe (backend kiem tra lai moi thao tac) ----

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

// ---- sinh vien ----

export function studentCheckIn(eid: string, mssv: string, name: string, opts: { token: string; demo: boolean }) {
  return api.post<CheckInResult | { kind: "expired" } | { kind: "locked"; until: number }>(`${ev(eid)}/checkin`, { mssv, name, ...opts });
}

type Who = Pick<Student, "mssv" | "name">;

export function holdSeat(eid: string, who: Who, key: string) {
  return api.post<{ until: number } | { error: string }>(`${ev(eid)}/holds`, { mssv: who.mssv, name: who.name, key });
}

export function releaseHold(eid: string, who: Who) {
  quiet(api.post(`${ev(eid)}/holds/release`, { mssv: who.mssv, name: who.name }));
}

export function confirmSeat(eid: string, who: Who, key: string) {
  return api.post<CheckInResult | { kind: "conflict"; message: string }>(`${ev(eid)}/holds/confirm`, { mssv: who.mssv, name: who.name, key });
}

// ---- admin / le tan ----

export function manualCheckIn(eid: string, mssv: string) {
  return api.post<CheckInResult>(`${ev(eid)}/admin/checkins/${encodeURIComponent(mssv)}`, {});
}

export function undoCheckIn(eid: string, mssv: string) {
  quiet(api.del(`${ev(eid)}/admin/checkins/${encodeURIComponent(mssv)}`));
}

export async function changeSeat(eid: string, mssv: string, zone: string, row: number, seat: number): Promise<string | null> {
  const r = await api.put<{ error: string | null }>(`${ev(eid)}/admin/students/${encodeURIComponent(mssv)}/seat`, { zone, row, seat });
  return r.error;
}

export function replaceStudents(eid: string, students: Student[]) {
  return api.put(`${ev(eid)}/admin/students`, { students });
}

export function setSeatTypes(eid: string, keys: string[], type: SeatType | "normal") {
  quiet(api.put(`${ev(eid)}/admin/seat-types`, { keys, type }));
}

export function setSeatMode(eid: string, seatMode: SeatMode) {
  quiet(api.put(`${ev(eid)}/admin/seat-mode`, { seatMode }));
}

export function updateSettings(eid: string, patch: Partial<DemoState["settings"]>) {
  quiet(api.patch(`${ev(eid)}/admin/settings`, patch));
}

export function updateEvent(eid: string, patch: Partial<Pick<DemoState["event"], "holdMinutes" | "lateAfterMinutes">>) {
  quiet(api.patch(`${ev(eid)}/admin/event`, patch));
}

export function resetDemo() {
  return api.post("/demo/reset", {});
}

/** Luu cac khu ghe; moves: khu da di chuyen bao nhieu o (de ghe co nguoi di theo). */
export async function saveSections(eid: string, sections: Section[], moves: Record<string, { dx: number; dy: number }>) {
  return api.put<{ error: string | null; renumbered?: number }>(`${ev(eid)}/admin/layout/sections`, { sections, moves });
}

/** Duong dan anh sinh vien; v la phien ban de trinh duyet tai lai khi doi anh. */
export function photoUrl(eid: string, mssv: string, v: number) {
  return api.url(`${ev(eid)}/photos/${encodeURIComponent(mssv)}?v=${v}`);
}

/** Anh nguoi thu i cua luot vinh danh dang chieu (man hinh san khau, khong can dang nhap). */
export function stagePhotoUrl(eid: string, i: number, v: number) {
  return api.url(`${ev(eid)}/stage-photo/${i}?v=${v}`);
}

/** Thu nho anh trong trinh duyet (canh dai toi da 900px, JPEG) roi tai len. */
export async function uploadPhoto(eid: string, mssv: string, file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Chỉ nhận file ảnh (JPG, PNG, HEIC đã đổi sang JPG…).");
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error("Trình duyệt không đọc được ảnh này. Thử đổi sang JPG hoặc PNG.");
  });
  const scale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // anh PNG trong suot thi lot nen trang
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const data = canvas.toDataURL("image/jpeg", 0.86);
  return api.put(`${ev(eid)}/admin/students/${encodeURIComponent(mssv)}/photo`, { data });
}

/** Tai anh da can chinh (JPEG data URL tu PhotoCropper) len cho sinh vien. */
export function uploadPhotoData(eid: string, mssv: string, data: string) {
  return api.put(`${ev(eid)}/admin/students/${encodeURIComponent(mssv)}/photo`, { data });
}

/** Lay anh hien tai cua sinh vien de can chinh lai. */
export async function fetchPhoto(eid: string, mssv: string, v: number) {
  const r = await fetch(photoUrl(eid, mssv, v), { credentials: "include" });
  if (!r.ok) throw new Error("Không tải được ảnh hiện tại.");
  return r.blob();
}

export function removePhoto(eid: string, mssv: string) {
  return api.del(`${ev(eid)}/admin/students/${encodeURIComponent(mssv)}/photo`);
}

/** Anh nen man hinh vinh danh; v la phien ban (state.honorBg). */
export function honorBgUrl(eid: string, v: number) {
  return api.url(`${ev(eid)}/honor-bg?v=${v}`);
}

/** Doi anh nen sang JPEG, canh dai toi da 1920px, roi tai len. */
export async function uploadHonorBg(eid: string, file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Chỉ nhận file ảnh (JPG, PNG).");
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error("Trình duyệt không đọc được ảnh này. Thử đổi sang JPG hoặc PNG.");
  });
  const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#061a30"; // PNG trong suot thi lot mau nen san khau
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const data = canvas.toDataURL("image/jpeg", 0.85);
  return api.put(`${ev(eid)}/admin/honor-bg`, { data });
}

export function honorLogoUrl(eid: string, v: number) {
  return api.url(`${ev(eid)}/honor-logo?v=${v}`);
}

/** Logo chuong trinh: giu PNG trong suot, canh dai toi da 800px. */
export async function uploadHonorLogo(eid: string, file: File) {
  if (!file.type.startsWith("image/")) throw new Error("Chỉ nhận file ảnh (PNG nền trong suốt là đẹp nhất).");
  const bmp = await createImageBitmap(file).catch(() => {
    throw new Error("Trình duyệt không đọc được ảnh này. Thử đổi sang PNG.");
  });
  const scale = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return api.put(`${ev(eid)}/admin/honor-logo`, { data: canvas.toDataURL("image/png") });
}

export function removeHonorLogo(eid: string) {
  return api.del(`${ev(eid)}/admin/honor-logo`);
}

export function removeHonorBg(eid: string) {
  return api.del(`${ev(eid)}/admin/honor-bg`);
}

export function saveHonors(eid: string, honors: HonorTurn[]) {
  return api.put(`${ev(eid)}/admin/honors`, { honors });
}

/** Chieu mot luot len man hinh vinh danh, null de tat. */
export function setHonorLive(eid: string, id: string | null) {
  return api.put(`${ev(eid)}/admin/honor-live`, { id });
}

export function saveGroups(eid: string, groups: SeatGroup[]) {
  return api.put(`${ev(eid)}/admin/groups`, { groups });
}

export function paintSeatGroups(eid: string, keys: string[], group: string | null) {
  // to ngay tren man hinh; ban cap nhat tu server se den qua stream
  const st = streams.get(statePath(eid, "admin"));
  const s = st?.data as DemoState | null | undefined;
  if (st && s) {
    const seatGroups = { ...s.seatGroups };
    for (const k of keys) {
      if (group) seatGroups[k] = group;
      else delete seatGroups[k];
    }
    st.data = { ...s, seatGroups };
    st.listeners.forEach((l) => l());
  }
  return api.put<{ error: string | null }>(`${ev(eid)}/admin/seat-groups`, { keys, group });
}

export function autoAssign(eid: string) {
  return api.post<{ assigned: number; short: { name: string; missing: number }[] }>(`${ev(eid)}/admin/auto-assign`, {});
}

export function addFixture(eid: string, f: Fixture) {
  quiet(api.post(`${ev(eid)}/admin/layout/fixtures`, { fixture: f }));
}

export function updateFixture(eid: string, id: string, patch: Partial<Fixture>) {
  // cap nhat tren man hinh ngay; ban cap nhat tu server se den qua stream
  const st = streams.get(statePath(eid, "admin"));
  const s = st?.data as DemoState | null | undefined;
  if (st && s) {
    st.data = { ...s, layout: { ...s.layout, fixtures: (s.layout.fixtures ?? []).map((f) => (f.id === id ? { ...f, ...patch } : f)) } };
    st.listeners.forEach((l) => l());
  }
  quiet(api.patch(`${ev(eid)}/admin/layout/fixtures/${encodeURIComponent(id)}`, patch));
}

export function removeFixture(eid: string, id: string) {
  quiet(api.del(`${ev(eid)}/admin/layout/fixtures/${encodeURIComponent(id)}`));
}

// ---- su kien (chi admin) ----

export type EventInput = Pick<EventInfo, "name" | "hall" | "date" | "start" | "end" | "seatMode"> & { zones: number; rows: number; seatsPerRow: number };

export function createEvent(input: EventInput) {
  return api.post<{ id: string }>("/events", input);
}

export function updateEventInfo(eid: string, patch: Partial<Pick<EventInfo, "name" | "hall" | "date" | "start" | "end">>) {
  return api.patch(ev(eid), patch);
}

export function deleteEvent(eid: string) {
  return api.del(ev(eid));
}
