import type { Section } from "./types";
import { GAP, SEAT, newId, nextSectionName } from "./hall";

/** Ham thuan cho trinh ve khu ghe (chi o frontend). Backend kiem tra lai khi luu. */

/** Them ghe vao o (cx, cy), mo rong khu neu o nam ngoai. */
export function addSeat(sec: Section, cx: number, cy: number): Section {
  const w = sec.rows[0]?.length ?? 0;
  const left = Math.max(0, sec.x - cx);
  const top = Math.max(0, sec.y - cy);
  const right = Math.max(0, cx - (sec.x + w - 1));
  const bottom = Math.max(0, cy - (sec.y + sec.rows.length - 1));
  const nw = w + left + right;
  const blank = GAP.repeat(nw);
  const rows = [
    ...Array.from({ length: top }, () => blank),
    ...sec.rows.map((l) => GAP.repeat(left) + l + GAP.repeat(right)),
    ...Array.from({ length: bottom }, () => blank),
  ];
  const x = sec.x - left;
  const y = sec.y - top;
  const r = cy - y;
  const c = cx - x;
  rows[r] = rows[r].slice(0, c) + SEAT + rows[r].slice(c + 1);
  return { ...sec, x, y, rows };
}

/** Bo ghe o (cx, cy); tra ve null neu khu khong con ghe. */
export function removeSeat(sec: Section, cx: number, cy: number): Section | null {
  const r = cy - sec.y;
  const c = cx - sec.x;
  if (sec.rows[r]?.[c] !== SEAT) return sec;
  const rows = sec.rows.slice();
  rows[r] = rows[r].slice(0, c) + GAP + rows[r].slice(c + 1);
  return trim({ ...sec, rows });
}

/** Cat bo hang / cot trong o mep. */
export function trim(sec: Section): Section | null {
  const filled = sec.rows.map((l) => l.includes(SEAT));
  const r0 = filled.indexOf(true);
  if (r0 < 0) return null;
  const r1 = filled.lastIndexOf(true);
  let c0 = Infinity;
  let c1 = -1;
  for (const l of sec.rows) {
    const a = l.indexOf(SEAT);
    if (a < 0) continue;
    c0 = Math.min(c0, a);
    c1 = Math.max(c1, l.lastIndexOf(SEAT));
  }
  return { ...sec, x: sec.x + c0, y: sec.y + r0, rows: sec.rows.slice(r0, r1 + 1).map((l) => l.slice(c0, c1 + 1)) };
}

export type Align = "left" | "center" | "right";

/** Hang ghe tu danh sach so ghe moi hang, can trai / giua / phai. */
export function buildRows(counts: number[], align: Align): string[] {
  const w = Math.max(...counts);
  return counts.map((n) => {
    const pad = w - n;
    const l = align === "left" ? 0 : align === "right" ? pad : Math.floor(pad / 2);
    return GAP.repeat(l) + SEAT.repeat(n) + GAP.repeat(pad - l);
  });
}

/** Doc "10" hoac "6,7,8" thanh so ghe cua tung hang (rows hang, so cuoi lap lai). */
export function parseCounts(text: string, rows: number): number[] | null {
  const parts = text.split(/[,;\s]+/).filter(Boolean).map(Number);
  if (!parts.length || parts.some((n) => !Number.isInteger(n) || n < 1 || n > 99)) return null;
  const n = Math.max(rows, parts.length);
  return Array.from({ length: n }, (_, i) => parts[Math.min(i, parts.length - 1)]);
}

/** Them `count` khu giong nhau canh nhau, ben duoi cac khu dang co. */
export function addBlocks(sections: Section[], count: number, rows: string[]): Section[] {
  const bottom = sections.reduce((m, s) => Math.max(m, s.y + s.rows.length), 1);
  const w = rows[0].length;
  const out = sections.slice();
  for (let i = 0; i < count; i++) out.push({ id: newId("sec"), name: nextSectionName(out), x: i * (w + 1), y: bottom + 1, rows });
  return out;
}

export const seatCount = (sec: Section) => sec.rows.reduce((n, l) => n + l.split(SEAT).length - 1, 0);
