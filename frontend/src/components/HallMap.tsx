import type { ReactNode } from "react";
import type { DemoState, HallLayout } from "@/lib/types";
import { CELL, PAD, seatsOf, type SeatCell } from "@/lib/hall";

/**
 * So do thu gon: moi ghe mot cham dat dung vi tri tren luoi, san khau ve theo vi tri that.
 * dot: kich thuoc cham (px); bo trong thi cham co gian theo chieu rong khung.
 */
export function HallDots({
  layout,
  cls,
  dot,
  gap,
  stageCls,
  stageLabel,
}: {
  layout: HallLayout;
  cls: (c: SeatCell) => string;
  dot?: number;
  gap: number | string;
  stageCls: string;
  stageLabel?: ReactNode;
}) {
  const seats = seatsOf(layout);
  if (!seats.length) return null;
  // san khau doi sang o luoi, lam tron ra ngoai
  const stages = (layout.fixtures ?? [])
    .filter((f) => f.type === "stage")
    .map((f) => ({
      id: f.id,
      x0: Math.floor((f.x - PAD) / CELL),
      y0: Math.floor((f.y - PAD) / CELL),
      x1: Math.max(Math.floor((f.x - PAD) / CELL) + 1, Math.ceil((f.x + f.w - PAD) / CELL)),
      y1: Math.max(Math.floor((f.y - PAD) / CELL) + 1, Math.round((f.y + f.h - PAD) / CELL)),
    }));
  const xs = [...seats.map((c) => c.cx), ...stages.flatMap((s) => [s.x0, s.x1 - 1])];
  const ys = [...seats.map((c) => c.cy), ...stages.flatMap((s) => [s.y0, s.y1 - 1])];
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const cols = Math.max(...xs) - minX + 1;
  const rows = Math.max(...ys) - minY + 1;
  // dot la kich thuoc toi da: khung hep thi cham tu nho lai
  const size = dot ? `minmax(0, ${dot}px)` : "minmax(0, 1fr)";
  return (
    <div className="grid justify-center" style={{ gridTemplateColumns: `repeat(${cols}, ${size})`, gap }}>
      {/* moi hang mot o vuong an de hang trong (loi di) van giu chieu cao */}
      {Array.from({ length: rows }, (_, r) => (
        <span key={`r${r}`} className="block aspect-square invisible" style={{ gridColumn: 1, gridRow: r + 1 }} />
      ))}
      {stages.map((s) => (
        <div
          key={s.id}
          className={`grid place-items-center ${stageCls}`}
          style={{ gridColumn: `${s.x0 - minX + 1} / ${s.x1 - minX + 1}`, gridRow: `${s.y0 - minY + 1} / ${s.y1 - minY + 1}`, minHeight: 8 }}
        >
          {stageLabel}
        </div>
      ))}
      {seats.map((c) => (
        <span
          key={c.key}
          className={`block rounded-full aspect-square ${cls(c)}`}
          style={{ gridColumn: c.cx - minX + 1, gridRow: c.cy - minY + 1 }}
        />
      ))}
    </div>
  );
}

type Props = {
  s: DemoState;
  highlight?: { zone: string; row: number; seat: number };
  mode: "live" | "locate";
  tone?: "light" | "dark";
  dot?: number;
  gap?: number;
};

/** So do hoi truong thu gon cho man hinh QR va dien thoai sinh vien. */
export default function HallMap({ s, highlight, mode, tone = "light", dot = 8, gap = 3 }: Props) {
  const bySeat = new Map(s.students.map((x) => [`${x.zone}-${x.row}-${x.seat}`, x]));
  const dark = tone === "dark";
  const target = highlight ? `${highlight.zone}-${highlight.row}-${highlight.seat}` : null;
  return (
    <div aria-hidden className="overflow-hidden">
      <HallDots
        layout={s.layout}
        dot={dot}
        gap={gap}
        stageCls={`rounded-full ${dark ? "bg-white/45" : "bg-ink/15"}`}
        cls={(c) => {
          const st = bySeat.get(c.key);
          if (c.key === target) return "bg-tdt-red seat-ping";
          if (mode === "locate") return highlight?.zone === c.zone ? (dark ? "bg-white/50" : "bg-hall-bright/40") : dark ? "bg-white/15" : "bg-ink/8";
          if (!st) return dark ? "bg-white/5" : "bg-ink/4";
          if (s.checkins[st.mssv]) return dark ? "bg-lamp" : "bg-hall";
          return dark ? "bg-white/20" : "bg-ink/12";
        }}
      />
    </div>
  );
}
