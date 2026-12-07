"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { DemoState } from "@/lib/types";
import { hasSeat, seatKey } from "@/lib/types";
import type { StaffUser } from "@/lib/auth";
import { formatDateVN, formatTime, pad2, seatCode } from "@/lib/text";
import { HallDots } from "@/components/HallMap";
import { ArrowRightIcon, CheckIcon, ClockIcon, DownloadIcon, QrIcon, SearchIcon, SeatIcon, UsersIcon } from "@/components/Icons";

export type ListFilter = "missing" | "noseat" | "held";

type Props = {
  s: DemoState;
  user: StaffUser;
  qrHref: string;
  onExport?: () => void;
  onOpenList: (f?: ListFilter) => void;
  onOpenMap: () => void;
};

/**
 * Tong quan ngay su kien, bo cuc kieu bang dieu khien tai chinh:
 * hang tren la the su kien, bon the so lieu va dong ho lap day;
 * hang giua la viec can xu ly, luot vao theo thoi gian va so do hoi truong;
 * cuoi cung la bang nguoi vua check-in.
 */
export default function Overview({ s, user, qrHref, onExport, onOpenList, onOpenMap }: Props) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(id);
  }, []);

  const total = s.students.length;
  const list = Object.values(s.checkins);
  const checked = list.length;
  const manual = list.filter((c) => c.method === "manual").length;
  const lastTen = list.filter((c) => now - new Date(c.at).getTime() < 10 * 60_000).length;
  const start = new Date(`${s.event.date}T${s.event.start}:00`).getTime();
  const started = now > start;
  const seated = s.students.filter(hasSeat);
  const missing = seated.filter((x) => !s.checkins[x.mssv]).length;
  const seatless = total - seated.length;
  const notYet = total - checked;
  const holding = Object.values(s.holds ?? {}).filter((h) => h.until > now).length;

  const todo: { n: number; text: string; tone: string; action?: { label: string; f: ListFilter } }[] = [];
  if (missing) todo.push({ n: missing, tone: "bg-hall-soft text-hall", text: started ? "Có ghế nhưng chưa đến" : "Có ghế, chưa check-in", action: { label: "Xem", f: "missing" } });
  if (seatless)
    todo.push(
      s.event.seatMode === "choose"
        ? { n: seatless, tone: "bg-warn-soft text-warn", text: "Chưa có ghế, sẽ tự chọn khi vào" }
        : { n: seatless, tone: "bg-red-soft text-tdt-red", text: "Chưa được xếp ghế", action: { label: "Xếp ghế", f: "noseat" } },
    );
  if (holding) todo.push({ n: holding, tone: "bg-ok-soft text-ok", text: "Đang chọn ghế lúc này", action: { label: "Xem", f: "held" } });

  return (
    <div className="space-y-5">
      <Greeting user={user} now={now} />

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-12">
        <EventCard s={s} total={total} qrHref={qrHref} onExport={onExport} onOpenList={onOpenList} />

        <div className="grid grid-cols-2 gap-4 xl:col-span-4">
          <Stat hero label="Đã check-in" value={checked} Icon={CheckIcon} delta={lastTen ? `+${lastTen}` : "0"} deltaText="trong 10 phút" />
          <Stat label="Chưa đến" value={notYet} Icon={ClockIcon} delta={total ? `${Math.round((notYet / total) * 100)}%` : "0%"} deltaText="danh sách" tone={notYet ? "down" : "flat"} />
          <Stat label="Chưa có ghế" value={seatless} Icon={SeatIcon} delta={s.event.seatMode === "choose" ? "Tự chọn" : "Cần xếp"} deltaText="" tone={seatless ? "down" : "flat"} />
          <Stat label="Lễ tân check-in hộ" value={manual} Icon={UsersIcon} delta={`${checked - manual}`} deltaText="quét QR" tone="up" />
        </div>

        <FillGauge s={s} checked={checked} missing={missing} total={total} onOpenMap={onOpenMap} />
      </div>

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-1 xl:col-span-4 content-start">
          <section className="card p-5" aria-labelledby="todo-h">
            <div className="flex items-center justify-between">
              <h2 id="todo-h" className="text-lg font-semibold">Cần xử lý</h2>
              <span className="text-xs text-muted">{todo.length ? `${todo.length} việc` : "Đã xong"}</span>
            </div>
            {todo.length ? (
              <ul className="mt-4 space-y-2.5">
                {todo.map((t) => (
                  <li key={t.text} className="flex items-center gap-3 rounded-2xl bg-paper/70 p-2.5 pr-3">
                    <span className={`kpi grid place-items-center min-w-12 h-12 px-2 rounded-xl text-lg ${t.tone}`}>{t.n}</span>
                    <span className="flex-1 text-[15px] leading-snug text-ink">{t.text}</span>
                    {t.action && (
                      <button onClick={() => onOpenList(t.action!.f)} className="btn-soft px-3.5 py-1.5 text-sm shrink-0">
                        {t.action.label}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-2xl bg-ok-soft text-ok px-4 py-3 text-[15px]">Không có việc gì cần xử lý. Mọi người đã vào chỗ.</p>
            )}
          </section>

          <FlowChart s={s} now={now} />
        </div>

        <LiveHall s={s} now={now} onOpenMap={onOpenMap} />
      </div>

      <RecentTable s={s} onOpenList={() => onOpenList()} />
    </div>
  );
}

function Greeting({ user, now }: { user: StaffUser; now: number }) {
  const h = new Date(now).getHours();
  const hello = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const given = user.name.trim().split(/\s+/).pop() ?? user.name;
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-bold leading-tight">
          {hello}, {given}
        </h1>
        
      </div>
      <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-sm text-body shadow-[0_0_0_1px_var(--color-line)]">
        <span className="live-dot w-2 h-2 rounded-full bg-ok" aria-hidden />
        Đang cập nhật trực tiếp · {formatTime(new Date(now).toISOString())}
      </span>
    </div>
  );
}

/** The su kien: tong so sinh vien, thong tin buoi, hai nut chinh va so lieu theo khu. */
function EventCard({ s, total, qrHref, onExport, onOpenList }: { s: DemoState; total: number; qrHref: string; onExport?: () => void; onOpenList: (f?: ListFilter) => void }) {
  const zones = s.layout.sections.map((sec) => {
    const inZone = s.students.filter((x) => hasSeat(x) && x.zone === sec.name);
    return { name: sec.name, have: inZone.length, inn: inZone.filter((x) => s.checkins[x.mssv]).length };
  });
  return (
    <section className="card p-5 flex flex-col xl:col-span-4" aria-labelledby="event-h">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">Tổng sinh viên</p>
          <p className="kpi mt-2 text-[40px]">{total.toLocaleString("vi-VN")}</p>
        </div>
        <span className="rounded-full bg-hall-soft text-hall px-3 py-1 text-xs font-semibold whitespace-nowrap">
          {s.event.seatMode === "choose" ? "Tự chọn ghế" : "BTC xếp ghế"}
        </span>
      </div>
      <h2 id="event-h" className="mt-3 text-[15px] font-semibold leading-snug line-clamp-2">{s.event.name}</h2>
      <p className="mt-0.5 text-sm text-body tabular-nums">
        {formatDateVN(s.event.date)} · {s.event.start}–{s.event.end} · {s.event.hall}
      </p>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Link href={qrHref} target="_blank" className="btn-primary py-2.5 text-sm">
          <QrIcon className="w-4 h-4" /> Màn hình QR
        </Link>
        {onExport ? (
          <button onClick={onExport} className="btn-soft py-2.5 text-sm">
            <DownloadIcon className="w-4 h-4" /> Xuất Excel
          </button>
        ) : (
          <button onClick={() => onOpenList()} className="btn-soft py-2.5 text-sm">
            <UsersIcon className="w-4 h-4" /> Danh sách
          </button>
        )}
      </div>

      {zones.length > 0 && (
        <div className="mt-5 pt-4 border-t border-line">
          <p className="text-sm font-medium">
            Theo khu <span className="text-muted font-normal">· {zones.length} khu</span>
          </p>
          <ul className="mt-3 flex gap-2.5 overflow-x-auto pb-1 -mx-1 px-1">
            {zones.map((z) => {
              const pct = z.have ? Math.round((z.inn / z.have) * 100) : 0;
              return (
                <li key={z.name} className="min-w-[6.5rem] flex-1 rounded-2xl bg-paper/70 p-3">
                  <p className="flex items-center gap-1.5 text-sm font-semibold">
                    <span className="grid place-items-center w-6 h-6 rounded-full bg-hall text-white text-[11px] font-bold">{z.name}</span>
                    Khu {z.name}
                  </p>
                  <p className="mt-2 kpi text-lg">
                    {z.inn}
                    <span className="unit text-sm"> / {z.have}</span>
                  </p>
                  <div className="mt-2 h-1.5 rounded-full bg-white overflow-hidden" aria-hidden>
                    <div className="h-full rounded-full bg-hall" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

function Stat({
  label,
  value,
  Icon,
  delta,
  deltaText,
  hero,
  tone = "up",
}: {
  label: string;
  value: number;
  Icon: (p: { className?: string }) => React.ReactNode;
  delta: string;
  deltaText: string;
  hero?: boolean;
  tone?: "up" | "down" | "flat";
}) {
  return (
    <div className={`${hero ? "stat-hero" : "card"} p-4 flex flex-col min-h-[9.5rem]`}>
      <div className="flex items-start justify-between gap-2">
        <p className={`text-sm font-medium leading-snug ${hero ? "text-white/90" : "text-body"}`}>{label}</p>
        <span className={`grid place-items-center w-8 h-8 rounded-full shrink-0 ${hero ? "bg-white/18" : "bg-paper text-muted"}`}>
          <Icon className="w-4 h-4" />
        </span>
      </div>
      <p className="kpi mt-auto text-[32px]">{value.toLocaleString("vi-VN")}</p>
      <p className={`mt-2 flex items-center gap-1.5 text-xs ${hero ? "text-white/80" : "text-muted"}`}>
        <span className={`delta delta-${tone}`}>{delta}</span>
        {deltaText}
      </p>
    </div>
  );
}

/** Dong ho vach: phan xanh dam la da vao, xanh nhat la co ghe chua den, xam la chua co ghe. */
function FillGauge({ s, checked, missing, total, onOpenMap }: { s: DemoState; checked: number; missing: number; total: number; onOpenMap: () => void }) {
  const N = 44;
  const pIn = total ? checked / total : 0;
  const pMiss = total ? missing / total : 0;
  const pct = Math.round(pIn * 100);
  const cx = 120;
  const cy = 118;
  const ticks = Array.from({ length: N }, (_, i) => {
    const deg = 150 + (240 * i) / (N - 1);
    const rad = (deg * Math.PI) / 180;
    const f = (i + 0.5) / N;
    const color = f <= pIn ? "var(--color-hall)" : f <= pIn + pMiss ? "var(--color-hall-mist)" : "#e3e8ef";
    return { x1: cx + Math.cos(rad) * 72, y1: cy + Math.sin(rad) * 72, x2: cx + Math.cos(rad) * 100, y2: cy + Math.sin(rad) * 100, color };
  });
  return (
    <section className="card p-5 flex flex-col md:col-span-2 xl:col-span-4" aria-labelledby="gauge-h">
      <div className="flex items-center justify-between">
        <h2 id="gauge-h" className="text-lg font-semibold">Tỉ lệ có mặt</h2>
        <span className="text-xs text-muted tabular-nums">{s.event.hall}</span>
      </div>
      <div className="relative mx-auto mt-2 w-full max-w-[17rem]">
        <svg viewBox="0 0 240 210" className="w-full" role="img" aria-label={`${pct}% sinh viên đã vào`}>
          {ticks.map((t, i) => (
            <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={t.color} strokeWidth={4.5} strokeLinecap="round" />
          ))}
        </svg>
        <div className="absolute inset-x-0 top-[34%] text-center">
          <p className="kpi text-[40px]">
            {pct}
            <span className="unit text-2xl">%</span>
          </p>
          <p className="mt-1 text-sm text-muted tabular-nums">
            {checked}/{total} đã vào
          </p>
          <button onClick={onOpenMap} className="mt-2 text-sm font-semibold text-hall hover:underline">
            Xem sơ đồ
          </button>
        </div>
      </div>
      <ul className="mt-auto flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-body">
        <li className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-hall" /> Đã vào</li>
        <li className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-hall-mist" /> Có ghế, chưa đến</li>
        <li className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-[#e3e8ef]" /> Chưa có ghế</li>
      </ul>
    </section>
  );
}

/** Cot luot vao moi 10 phut, 12 moc gan nhat. Cot cao nhat to xanh dam. */
function FlowChart({ s, now }: { s: DemoState; now: number }) {
  const STEP = 10 * 60_000;
  const times = Object.values(s.checkins).map((c) => new Date(c.at).getTime());
  const dayStart = new Date(`${s.event.date}T${s.event.start}:00`).getTime() - 2 * 3600_000;
  const dayEnd = new Date(`${s.event.date}T${s.event.end}:00`).getTime();
  // dang dien ra thi moc cuoi la bay gio, neu khong thi la luot vao cuoi cung
  const anchor = now >= dayStart && now <= dayEnd ? now : times.length ? Math.max(...times) : now;
  const end = Math.ceil(anchor / STEP) * STEP;
  const buckets = Array.from({ length: 12 }, (_, i) => {
    const from = end - (12 - i) * STEP;
    return { from, n: times.filter((t) => t >= from && t < from + STEP).length };
  });
  const max = Math.max(1, ...buckets.map((b) => b.n));
  const peak = buckets.reduce((a, b) => (b.n > a.n ? b : a), buckets[0]);
  const label = (t: number) => {
    const d = new Date(t);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  };
  return (
    <section className="card p-5" aria-labelledby="flow-h">
      <div className="flex items-center justify-between">
        <h2 id="flow-h" className="text-lg font-semibold">Lượt vào theo thời gian</h2>
        <span className="text-xs text-muted">mỗi 10 phút</span>
      </div>
      <p className="mt-1 text-sm text-body">
        {peak.n ? (
          <>
            Đông nhất lúc <b className="text-ink tabular-nums">{label(peak.from)}</b> với <b className="text-ink tabular-nums">{peak.n}</b> lượt
          </>
        ) : (
          "Chưa có lượt vào trong 2 giờ gần đây"
        )}
      </p>
      <div className="mt-4 flex items-end gap-1.5 h-28" role="img" aria-label="Biểu đồ lượt vào mỗi 10 phút">
        {buckets.map((b) => (
          <div key={b.from} className="flex-1 h-full flex flex-col justify-end" title={`${label(b.from)}: ${b.n} lượt`}>
            <div
              className={`rounded-md ${b.n && b.from === peak.from ? "bg-hall" : b.n ? "bg-hall-mist" : "bg-paper"}`}
              style={{ height: `${Math.max(6, (b.n / max) * 100)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted tabular-nums">
        <span>{label(buckets[0].from)}</span>
        <span>{label(buckets[6].from)}</span>
        <span>{label(end)}</span>
      </div>
    </section>
  );
}

/** So do hoi truong thu nho: moi ghe mot cham, ghe co nguoi to xanh TDTU, nguoi vua vao nhap nhay do. */
function LiveHall({ s, now, onOpenMap }: { s: DemoState; now: number; onOpenMap: () => void }) {
  const bySeat = useMemo(() => new Map(s.students.filter(hasSeat).map((x) => [seatKey(x), x])), [s.students]);
  const held = new Set(Object.entries(s.holds ?? {}).filter(([, h]) => h.until > now).map(([k]) => k));
  const latest = Object.values(s.checkins).sort((a, b) => b.at.localeCompare(a.at))[0]?.mssv;
  return (
    <section className="card p-5 sm:p-6 xl:col-span-8 flex flex-col" aria-labelledby="hall-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="hall-h" className="text-lg font-semibold">Sơ đồ hội trường</h2>
          <p className="text-sm text-body">Mỗi chấm là một ghế, cập nhật ngay khi sinh viên check-in.</p>
        </div>
        <button onClick={onOpenMap} className="btn-soft px-4 py-2 text-sm">
          Quản lý sơ đồ <ArrowRightIcon />
        </button>
      </div>

      <div className="mt-6 flex-1 grid place-items-center rounded-2xl bg-paper/60 px-3 py-6" aria-hidden>
        <div className="w-full max-w-[46rem]">
          <HallDots
            layout={s.layout}
            dot={14}
            gap="clamp(2px, 0.45vw, 5px)"
            stageCls="rounded-full bg-white shadow-[0_0_0_1px_var(--color-line)] text-[10px] font-semibold uppercase tracking-wider text-muted"
            stageLabel="Sân khấu"
            cls={(c) => {
              const t = s.seatTypes?.[c.key];
              const st = bySeat.get(c.key);
              const inside = st && s.checkins[st.mssv];
              return inside
                ? st?.mssv === latest
                  ? "bg-tdt-red seat-ping"
                  : "bg-hall"
                : held.has(c.key)
                  ? "bg-white shadow-[inset_0_0_0_2px_var(--color-tdt-red)] live-dot"
                  : st
                    ? "bg-hall-mist"
                    : t === "blocked"
                      ? "bg-transparent"
                      : t === "vip"
                        ? "bg-white shadow-[inset_0_0_0_1.5px_var(--color-lamp)]"
                        : "bg-[#dfe5ec]";
            }}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-body">
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-hall" /> Đã vào</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-tdt-red" /> Vừa vào</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-hall-mist" /> Có ghế, chưa đến</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-white shadow-[inset_0_0_0_2px_var(--color-tdt-red)]" /> Đang chọn</span>
        <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#dfe5ec]" /> Ghế trống</span>
      </div>
    </section>
  );
}

/** Bang nguoi vua check-in, co o tim nhanh theo MSSV hoac ho ten. */
function RecentTable({ s, onOpenList }: { s: DemoState; onOpenList: () => void }) {
  const [q, setQ] = useState("");
  const byMssv = useMemo(() => new Map(s.students.map((x) => [x.mssv, x])), [s.students]);
  const lateAt = new Date(`${s.event.date}T${s.event.start}:00`).getTime() + s.event.lateAfterMinutes * 60_000;
  const needle = q.trim().toLowerCase();
  const rows = Object.values(s.checkins)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((c) => ({ c, st: byMssv.get(c.mssv) }))
    .filter(({ c, st }) => !needle || c.mssv.includes(needle) || st?.name.toLowerCase().includes(needle))
    .slice(0, 8);

  return (
    <section className="card p-5" aria-labelledby="recent-h">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="recent-h" className="text-lg font-semibold">Hoạt động gần đây</h2>
        <div className="flex items-center gap-2">
          <div className="relative">
            <label htmlFor="recent-q" className="sr-only">Lọc theo MSSV hoặc họ tên</label>
            <SearchIcon className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              id="recent-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Lọc"
              className="w-40 rounded-full bg-paper pl-9 pr-3 py-2 text-sm outline-none focus:bg-white focus:shadow-[0_0_0_1.5px_var(--color-hall-bright)]"
            />
          </div>
          <button onClick={onOpenList} className="btn-soft px-4 py-2 text-sm">
            Tất cả <ArrowRightIcon />
          </button>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto -mx-5">
        <table className="w-full min-w-[44rem] text-left text-[15px]">
          <thead>
            <tr className="text-xs text-muted bg-paper/70">
              <th className="font-medium py-2.5 pl-5 pr-3">MSSV</th>
              <th className="font-medium py-2.5 px-3">Họ tên</th>
              <th className="font-medium py-2.5 px-3">Lớp / khoa</th>
              <th className="font-medium py-2.5 px-3">Ghế</th>
              <th className="font-medium py-2.5 px-3">Hình thức</th>
              <th className="font-medium py-2.5 px-3">Trạng thái</th>
              <th className="font-medium py-2.5 pl-3 pr-5 text-right">Giờ vào</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map(({ c, st }) => {
              const late = new Date(c.at).getTime() > lateAt;
              return (
                <tr key={c.mssv} className="hover:bg-paper/50">
                  <td className="py-3 pl-5 pr-3 tabular-nums text-body">{c.mssv}</td>
                  <td className="py-3 px-3 font-medium">{st?.name ?? "—"}</td>
                  <td className="py-3 px-3 text-body">{st?.unit || "—"}</td>
                  <td className="py-3 px-3 font-semibold tabular-nums text-hall">{st ? seatCode(st, "—") : "—"}</td>
                  <td className="py-3 px-3">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${c.method === "manual" ? "bg-warn-soft text-warn" : "bg-hall-soft text-hall"}`}>
                      {c.method === "manual" ? <UsersIcon className="w-3.5 h-3.5" /> : <QrIcon className="w-3.5 h-3.5" />}
                      {c.method === "manual" ? "Lễ tân" : "Quét QR"}
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${late ? "text-tdt-red" : "text-ok"}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${late ? "bg-tdt-red" : "bg-ok"}`} />
                      {late ? "Đến muộn" : "Đúng giờ"}
                    </span>
                  </td>
                  <td className="py-3 pl-3 pr-5 text-right tabular-nums text-body">{formatTime(c.at)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-body">
                  {needle ? "Không có ai khớp với từ khóa." : "Chưa có ai check-in."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
