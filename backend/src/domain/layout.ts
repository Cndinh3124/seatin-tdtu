import type { Fixture, HallLayout, Section } from "./types.js";
import { CELL, GAP, PAD, SEAT, cellPx, newId, rectSection } from "./hall.js";

/**
 * Chi o backend: tao so do mac dinh, chuyen so do cu (khu deu nhau) sang khu ve theo o,
 * va kiem tra so do admin gui len.
 */

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** San khau phia tren, cac khu chu nhat xep 2 cot nhu ban cu. */
export function defaultLayout(dims: { zones: number; rows: number; seatsPerRow: number }): HallLayout {
  const { zones, rows, seatsPerRow: per } = dims;
  const sections: Section[] = Array.from({ length: zones }, (_, i) =>
    rectSection(LETTERS[i], (i % 2) * (per + 1), 2 + Math.floor(i / 2) * (rows + 1), rows, per),
  );
  const cols = zones > 1 ? per * 2 + 1 : per;
  const bands = Math.ceil(zones / 2);
  const W = cellPx(cols) + PAD;
  const H = cellPx(2 + bands * (rows + 1) - 1) + PAD;
  const stageW = Math.min(cols, per + 1) * CELL;
  const fixtures: Fixture[] = [
    { id: "stage-main", type: "stage", x: cellPx(0) + (cols * CELL - stageW) / 2, y: PAD, w: stageW, h: 56 },
    { id: "exit-l", type: "exit", x: 8, y: H - 48, w: 96, h: 36 },
    { id: "exit-r", type: "exit", x: W - 104, y: H - 48, w: 96, h: 36 },
    { id: "door-main", type: "door", x: W / 2 - 48, y: H - 30, w: 96, h: 22, label: "Cửa chính" },
    { id: "toilet-1", type: "toilet", x: W - 80, y: 8, w: 72, h: 52 },
    { id: "desk-1", type: "desk", x: 8, y: 8, w: 120, h: 44 },
  ];
  return { sections, fixtures };
}

type OldLayout = { zones?: string[]; rows?: number; seatsPerRow?: number; fixtures?: Fixture[]; sections?: Section[] };

/** So do kieu cu {zones, rows, seatsPerRow}: doi sang khu ve theo o, giu ma ghe va vat the. */
export function upgradeLayout(old: OldLayout): HallLayout {
  if (Array.isArray(old.sections)) return old as HallLayout;
  const zones = old.zones ?? ["A"];
  const rows = old.rows ?? 1;
  const per = old.seatsPerRow ?? 1;
  const sections = zones.map((z, i) => ({ ...rectSection(z, (i % 2) * (per + 1), 2 + Math.floor(i / 2) * (rows + 1), rows, per) }));
  const cols = zones.length > 1 ? per * 2 + 1 : per;
  const fixtures = [...(old.fixtures ?? [])];
  if (!fixtures.some((f) => f.type === "stage")) {
    const stageW = Math.min(cols, per + 1) * CELL;
    fixtures.unshift({ id: "stage-main", type: "stage", x: cellPx(0) + (cols * CELL - stageW) / 2, y: PAD, w: stageW, h: 56 });
  }
  return { sections, fixtures };
}

const NAME = /^[A-Za-z0-9]{1,4}$/;
export const MAX_SEATS = 6000;

/** Kiem tra va lam sach danh sach khu admin gui len. Tra ve thong bao loi neu sai. */
export function cleanSections(input: unknown): { sections: Section[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "Thiếu danh sách khu" };
  const sections: Section[] = [];
  const names = new Set<string>();
  const cells = new Map<string, string>();
  let total = 0;
  for (const raw of input as Partial<Section>[]) {
    const name = String(raw?.name ?? "").trim().toUpperCase();
    if (!NAME.test(name)) return { error: `Tên khu "${name}" không hợp lệ: 1–4 chữ cái hoặc số, không dấu.` };
    if (names.has(name)) return { error: `Trùng tên khu ${name}.` };
    names.add(name);
    const x = Number(raw?.x);
    const y = Number(raw?.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x > 400 || y > 400) return { error: `Vị trí khu ${name} không hợp lệ.` };
    const rows = Array.isArray(raw?.rows) ? raw.rows.map(String) : [];
    const width = rows[0]?.length ?? 0;
    if (!rows.length || !width || rows.some((l) => l.length !== width || [...l].some((ch) => ch !== SEAT && ch !== GAP)))
      return { error: `Khu ${name} có hàng ghế không hợp lệ.` };
    const seatRows = rows.filter((l) => l.includes(SEAT));
    if (!seatRows.length) return { error: `Khu ${name} chưa có ghế nào.` };
    const firstRow = raw?.firstRow === undefined ? 1 : Number(raw.firstRow);
    if (!Number.isInteger(firstRow) || firstRow < 1 || firstRow - 1 + seatRows.length > 99) return { error: `Số hàng của khu ${name} phải từ 1 đến 99.` };
    if (seatRows.some((l) => l.split(SEAT).length - 1 > 99)) return { error: `Mỗi hàng của khu ${name} tối đa 99 ghế.` };
    for (let r = 0; r < rows.length; r++)
      for (let c = 0; c < width; c++) {
        if (rows[r][c] !== SEAT) continue;
        total++;
        const id = `${x + c},${y + r}`;
        const owner = cells.get(id);
        if (owner) return { error: `Khu ${name} chồng lên khu ${owner}.` };
        cells.set(id, name);
      }
    const id = typeof raw?.id === "string" && raw.id ? raw.id.slice(0, 40) : newId("sec");
    sections.push({ id, name, x, y, rows, ...(firstRow !== 1 ? { firstRow } : {}) });
  }
  if (!sections.length) return { error: "Hội trường phải có ít nhất một khu ghế." };
  if (total > MAX_SEATS) return { error: `Tối đa ${MAX_SEATS} ghế.` };
  return { sections };
}
