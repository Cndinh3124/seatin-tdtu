import type { DemoState, Fixture, FixtureType, HallLayout, Section, Student } from "./types.js";
import { normalizeName } from "./text.js";

/** Kich thuoc so do hoi truong, dung chung cho luoi ghe, trinh tao so do va du lieu mau. */
export const CELL = 44; // mot o luoi = mot ghe ke ca dem = vung cham toi thieu
export const PAD = 64; // le quanh khu ghe, cho loi thoat, cua, nha ve sinh
export const SNAP = 11; // 1/4 ghe
export const SEAT = "#";
export const GAP = ".";

/** Toa do pixel cua o luoi (cx, cy). */
export const cellPx = (c: number) => PAD + c * CELL;

export type SeatCell = {
  key: string;
  zone: string;
  row: number;
  seat: number;
  /** o luoi tuyet doi */
  cx: number;
  cy: number;
  section: Section;
};

const cache = new WeakMap<Section[], { list: SeatCell[]; byKey: Map<string, SeatCell>; byCell: Map<string, SeatCell> }>();
const cellId = (cx: number, cy: number) => `${cx},${cy}`;

function index(sections: Section[]) {
  let hit = cache.get(sections);
  if (hit) return hit;
  const list: SeatCell[] = [];
  for (const section of sections) {
    let row = (section.firstRow ?? 1) - 1;
    section.rows.forEach((line, r) => {
      if (!line.includes(SEAT)) return;
      row++;
      let seat = 0;
      for (let c = 0; c < line.length; c++) {
        if (line[c] !== SEAT) continue;
        seat++;
        list.push({ key: `${section.name}-${row}-${seat}`, zone: section.name, row, seat, cx: section.x + c, cy: section.y + r, section });
      }
    });
  }
  hit = { list, byKey: new Map(list.map((s) => [s.key, s])), byCell: new Map(list.map((s) => [cellId(s.cx, s.cy), s])) };
  cache.set(sections, hit);
  return hit;
}

/** Moi ghe theo thu tu khu, hang, ghe. */
export const seatsOf = (layout: Pick<HallLayout, "sections">) => index(layout.sections).list;
export const seatAt = (layout: Pick<HallLayout, "sections">, key: string) => index(layout.sections).byKey.get(key);
export const seatAtCell = (layout: Pick<HallLayout, "sections">, cx: number, cy: number) => index(layout.sections).byCell.get(cellId(cx, cy));

/** Hang lon nhat cua mot khu (de loc danh sach). */
export function rowsOf(section: Section) {
  return (section.firstRow ?? 1) - 1 + section.rows.filter((l) => l.includes(SEAT)).length;
}

/** Kich thuoc so do theo pixel; extra them o trong ben phai / duoi cho trinh ve. */
export function hallBounds(layout: HallLayout, extra = 0) {
  let w = 0;
  let h = 0;
  for (const s of layout.sections) {
    w = Math.max(w, cellPx(s.x + (s.rows[0]?.length ?? 0)));
    h = Math.max(h, cellPx(s.y + s.rows.length));
  }
  for (const f of layout.fixtures ?? []) {
    w = Math.max(w, f.x + f.w);
    h = Math.max(h, f.y + f.h);
  }
  return { W: Math.max(w + PAD, cellPx(8)) + extra * CELL, H: Math.max(h + PAD, cellPx(6)) + extra * CELL };
}

export const FIXTURE_KINDS: Record<FixtureType, { label: string; w: number; h: number; hint: string }> = {
  stage: { label: "Sân khấu", w: 440, h: 56, hint: "Kéo dài, xoay theo hội trường" },
  wall: { label: "Vách ngăn", w: 176, h: 10, hint: "Ngăn lối đi, khu kỹ thuật" },
  exit: { label: "Lối thoát hiểm", w: 96, h: 36, hint: "Biển xanh EXIT" },
  toilet: { label: "Nhà vệ sinh", w: 72, h: 52, hint: "WC" },
  door: { label: "Cửa ra vào", w: 96, h: 22, hint: "Nơi lễ tân đứng" },
  desk: { label: "Bàn kỹ thuật", w: 120, h: 44, hint: "Âm thanh, máy chiếu" },
};

export const snap = (v: number) => Math.round(v / SNAP) * SNAP;

export function newFixture(type: FixtureType, cx: number, cy: number): Fixture {
  const k = FIXTURE_KINDS[type];
  return { id: `${type}-${Math.random().toString(36).slice(2, 8)}`, type, x: snap(cx - k.w / 2), y: snap(cy - k.h / 2), w: k.w, h: k.h };
}

export const newId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`;

/** Khu hinh chu nhat rows x perRow ghe. */
export function rectSection(name: string, x: number, y: number, rows: number, perRow: number): Section {
  return { id: newId("sec"), name, x, y, rows: Array.from({ length: rows }, () => SEAT.repeat(perRow)) };
}

/** Ten khu tiep theo chua dung: A..Z, roi AA, AB... */
export function nextSectionName(sections: Section[]) {
  const used = new Set(sections.map((s) => s.name));
  for (let i = 0; ; i++) {
    const name = i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(65 + Math.floor(i / 26) - 1) + String.fromCharCode(65 + (i % 26));
    if (!used.has(name)) return name;
  }
}

// ---- nhom ghe (khoa) ----

export const GROUP_COLORS = ["#2f6fdf", "#e2574c", "#2e9d5b", "#f0a020", "#8e5bd8", "#14a3b8", "#d6458f", "#7a8b2a", "#b5651d", "#4b5bb8", "#c0392b", "#16806a"];

/** Nhom cua sinh vien: cot lop/khoa trung ten nhom (khong phan biet hoa thuong, dau). */
export function groupOf(s: Pick<DemoState, "groups">, student: Pick<Student, "unit">) {
  if (!student.unit) return undefined;
  const u = normalizeName(student.unit);
  return s.groups.find((g) => normalizeName(g.name) === u);
}

/** Ghe danh cho nhom khac thi sinh vien khong tu chon duoc; ghe chua to thi ai cung chon duoc. */
export function seatAllowedFor(s: Pick<DemoState, "groups" | "seatGroups">, key: string, student: Pick<Student, "unit">) {
  const gid = s.seatGroups[key];
  return !gid || groupOf(s, student)?.id === gid;
}
