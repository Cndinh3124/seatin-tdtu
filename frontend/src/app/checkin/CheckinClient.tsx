"use client";

import { use, useEffect, useRef, useState } from "react";
import { browser } from "react-dom";
import { useSearchParams } from "next/navigation";
import { studentCheckIn, useDemo, type CheckInResult } from "@/lib/store";
import { formatDateVN, formatTime, pad2 } from "@/lib/text";
import { AlertIcon, CalendarIcon, CheckIcon, ClockIcon, PinIcon, XIcon } from "@/components/Icons";
import HallMap from "@/components/HallMap";
import SeatChooser from "./SeatChooser";
import type { DemoState } from "@/lib/types";
import { hasSeat } from "@/lib/types";
import { Logo } from "@/components/Brand";

const LOCK_KEY = "tdtu-checkin-lock";
const MAX_FAILS = 5;
const LOCK_MINUTES = 5;

type Lock = { fails: number; until?: number };
function readLock(): Lock {
  try {
    return JSON.parse(localStorage.getItem(LOCK_KEY) ?? "") as Lock;
  } catch {
    return { fails: 0 };
  }
}
function writeLock(l: Lock) {
  localStorage.setItem(LOCK_KEY, JSON.stringify(l));
}

type View = CheckInResult | { kind: "expired" } | { kind: "offline" } | { kind: "locked"; until: number } | null;

export default function CheckinClient() {
  use(browser("Khoa thu lai luu trong localStorage cua dien thoai."));
  const params = useSearchParams();
  const eid = params.get("e");
  const s = useDemo(eid);
  const token = params.get("t") ?? "";
  const demoBypass = params.get("demo") === "1"; // link tu trang demo, khong quet QR
  const [mssv, setMssv] = useState("");
  const [name, setName] = useState("");
  const [view, setView] = useState<View>(() => {
    const l = readLock();
    return l.until && l.until > Date.now() ? { kind: "locked", until: l.until } : null;
  });
  const [failsLeft, setFailsLeft] = useState(() => MAX_FAILS - (readLock().fails ?? 0));
  const [busy, setBusy] = useState(false);
  const mssvRef = useRef<HTMLInputElement>(null);

  // Tren dien thoai ban phim day trang xuong, cuon len de thay ket qua
  useEffect(() => {
    if (view) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [view]);

  if (!eid)
    return (
      <main className="soar flex-1 min-h-screen grid place-items-center px-4">
        <div className="max-w-md w-full">
          <Notice tone="warn" title="Chưa chọn sự kiện" body="Quét mã QR trên màn hình ở cửa hội trường để mở đúng trang check-in." />
        </div>
      </main>
    );
  if (!s) return <div className="soar flex-1 min-h-screen" />;
  const { event } = s;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!s) return;
    const lock = readLock();
    if (lock.until && lock.until > Date.now()) {
      setView({ kind: "locked", until: lock.until });
      return;
    }
    setBusy(true);
    try {
      // backend kiem tra ma QR va doi chieu danh sach
      const r = await studentCheckIn(s.event.id, mssv, name, { token, demo: demoBypass });
      if (r.kind === "expired") {
        setView(r);
      } else if (r.kind === "locked") {
        // server dem lan sai theo may va theo MSSV, khoa ca khi da xoa bo dem tren dien thoai
        writeLock({ fails: 0, until: r.until });
        setFailsLeft(MAX_FAILS);
        setView(r);
      } else if (r.kind === "notfound") {
        const fails = (lock.fails ?? 0) + 1;
        if (fails >= MAX_FAILS) {
          const until = Date.now() + LOCK_MINUTES * 60_000;
          writeLock({ fails: 0, until });
          setView({ kind: "locked", until });
          setFailsLeft(MAX_FAILS);
        } else {
          writeLock({ fails });
          setFailsLeft(MAX_FAILS - fails);
          setView(r);
        }
      } else {
        writeLock({ fails: 0 });
        setFailsLeft(MAX_FAILS);
        setView(r);
      }
    } catch {
      setView({ kind: "offline" });
    } finally {
      setBusy(false);
    }
  }

  function back() {
    setView(null);
    setTimeout(() => mssvRef.current?.focus(), 0);
  }

  const isForm = view === null || view.kind === "notfound";

  return (
    <main className="soar flex-1 min-h-screen flex flex-col overflow-x-hidden">
      <header className="relative max-w-md w-full mx-auto px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-3 px-1">
          <Logo onDark className="h-7" priority />
          <span className="pill">
            <span className="w-1.5 h-1.5 rounded-full bg-[#4ade80] live-dot" aria-hidden />
            Đang mở check-in
          </span>
        </div>

        {/* the su kien: dai mau xanh do TDTU o mep tren */}
        <section className={`glass overflow-hidden ${isForm ? "mt-6" : "mt-4"}`} aria-label="Thông tin sự kiện">
          <div className="h-1 bg-gradient-to-r from-[#0067ac] via-[#2b93dc] to-[#de412e]" aria-hidden />
          <div className={isForm ? "p-5" : "px-5 py-4"}>
            <p className="text-[13px] font-medium uppercase tracking-[0.08em] text-[var(--soar-cyan)]">Sự kiện</p>
            <h1 className={`soar-headline mt-1.5 ${isForm ? "text-[28px]" : "text-[24px]"}`}>{event.name}</h1>
            {isForm ? (
              <dl className="mt-4 grid grid-cols-3 gap-2">
                {[
                  { k: "Giờ", v: event.start, Icon: ClockIcon },
                  { k: "Ngày", v: formatDateVN(event.date).slice(0, 5), Icon: CalendarIcon },
                  { k: "Hội trường", v: event.hall.replace(/^Hội trường\s*/i, "") || event.hall, Icon: PinIcon },
                ].map(({ k, v, Icon }) => (
                  <div key={k} className="glass-inset px-2.5 py-2.5 min-w-0">
                    <dt className="flex items-center gap-1 text-[12px] whitespace-nowrap text-[var(--soar-text-2)]">
                      <Icon className="w-3.5 h-3.5" /> {k}
                    </dt>
                    <dd className="mt-1 text-[17px] font-semibold tnum truncate">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="mt-1.5 text-[15px] text-[var(--soar-text-2)] tnum">
                {event.start} · {formatDateVN(event.date)} · {event.hall}
              </p>
            )}
          </div>
        </section>
      </header>

      <div className="relative flex-1 w-full max-w-md mx-auto px-4 pt-4 pb-8">
        {isForm ? (
          <form onSubmit={submit} className="glass rise p-5 space-y-5">
            <div>
              <p className="text-[19px] font-semibold">Nhận vị trí ghế</p>
              <p className="mt-1 text-[15px] text-[var(--soar-text-2)]">Nhập MSSV và họ tên giống trong danh sách đăng ký.</p>
            </div>
            {view?.kind === "notfound" && (
              <div role="alert" className="rise glass-inset p-4 flex gap-3">
                <span className="bad-ring w-9 h-9 shrink-0"><XIcon className="w-4 h-4" /></span>
                <div className="text-[16px]">
                  <p className="font-semibold text-[#ff8b97]">{view.message ? "Chưa check-in được" : "Không có trong danh sách sự kiện"}</p>
                  <p className="mt-1 text-[var(--soar-text-2)]">{view.message ?? "Kiểm tra lại MSSV và họ tên đầy đủ. Nếu vẫn không được, gặp lễ tân tại cửa."}</p>
                  <p className="mt-2 text-sm text-white/45">Còn {failsLeft} lần thử trên điện thoại này.</p>
                </div>
              </div>
            )}

            <label className="block">
              <span className="text-sm font-medium text-[var(--soar-text-2)]">Mã số sinh viên</span>
              <input
                ref={mssvRef}
                value={mssv}
                onChange={(e) => setMssv(e.target.value.replace(/\s/g, ""))}
                inputMode="numeric"
                autoComplete="off"
                required
                placeholder="52300123"
                className="field-dark mt-1.5 tnum tracking-wide"
              />
            </label>
            <label className="block">
              <span className="text-sm font-medium text-[var(--soar-text-2)]">Họ và tên</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                required
                placeholder="Nguyễn Văn An"
                className="field-dark mt-1.5"
              />
              <span className="mt-1.5 block text-sm text-white/40">
                {s.settings.allowSelfRegister
                  ? "Chưa có trong danh sách vẫn check-in được: nhập đúng MSSV và họ tên có dấu đầy đủ."
                  : "Gõ có dấu hoặc không dấu đều được."}
              </span>
            </label>
            <button disabled={busy} className="btn-glow w-full text-lg py-4">
              {busy ? "Đang kiểm tra" : <>Nhận vị trí ghế <span aria-hidden>→</span></>}
            </button>
          </form>
        ) : view.kind === "ok" || view.kind === "already" ? (
          <Ticket view={view} s={s} onBack={back} />
        ) : view.kind === "choose" ? (
          <SeatChooser s={s} student={view.student} tag={view.tag} onBack={back} onDone={(r) => setView(r)} />
        ) : view.kind === "noseat" ? (
          <div className="space-y-3">
            <Notice tone="warn" title="Bạn chưa có ghế" body="Ban tổ chức chưa xếp ghế cho bạn. Gặp lễ tân tại cửa để được xếp ghế và check-in." />
            <button onClick={back} className="btn-ghost w-full py-3.5">Quay lại</button>
          </div>
        ) : view.kind === "offline" ? (
          <div className="space-y-3">
            <Notice tone="warn" title="Không kết nối được máy chủ" body="Kiểm tra wifi hoặc 4G rồi thử lại. Nếu vẫn lỗi, gặp lễ tân tại cửa." />
            <button onClick={back} className="btn-ghost w-full py-3.5">Thử lại</button>
          </div>
        ) : view.kind === "expired" ? (
          <Notice tone="warn" title="Mã QR này đã cũ" body="Mã trên màn hình ở cửa đổi sau mỗi 30 giây. Quét lại mã đang hiển thị để tiếp tục." />
        ) : (
          <Notice
            tone="bad"
            title="Tạm khóa trên điện thoại này"
            body={`Đã nhập sai ${MAX_FAILS} lần. Thử lại sau ${formatTime(new Date(view.until).toISOString())}, hoặc gặp lễ tân tại cửa để được check-in ngay.`}
          />
        )}
      </div>

      {isForm && (
        <footer className="max-w-md w-full mx-auto px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center text-[13px] text-white/45">
          Gặp khó khăn? Đến bàn lễ tân tại cửa hội trường để được hỗ trợ.
        </footer>
      )}
    </main>
  );
}

/** Dong ho nua vong: so nguoi da vao tren tong so. */
function Gauge({ value, total }: { value: number; total: number }) {
  const frac = total ? Math.min(1, value / total) : 0;
  const r = 70;
  const len = Math.PI * r;
  const ticks = Array.from({ length: 21 }, (_, i) => {
    const a = Math.PI * (1 - i / 20);
    return { x1: 90 + Math.cos(a) * 84, y1: 90 - Math.sin(a) * 84, x2: 90 + Math.cos(a) * (i % 5 ? 88 : 91), y2: 90 - Math.sin(a) * (i % 5 ? 88 : 91) };
  });
  return (
    <div className="relative w-[180px] mx-auto">
      <svg viewBox="0 0 180 100" className="w-full" aria-hidden>
        <defs>
          <linearGradient id="gauge-g" x1="0" x2="1">
            <stop offset="0" stopColor="#0067ac" />
            <stop offset="1" stopColor="#7cc7f2" />
          </linearGradient>
        </defs>
        {ticks.map((t, i) => (
          <line key={i} {...t} stroke="rgb(255 255 255 / 0.25)" strokeWidth={1.2} strokeLinecap="round" />
        ))}
        <path d={`M20 90 A${r} ${r} 0 0 1 160 90`} fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth={10} strokeLinecap="round" />
        <path
          d={`M20 90 A${r} ${r} 0 0 1 160 90`}
          fill="none"
          stroke="url(#gauge-g)"
          strokeWidth={10}
          strokeLinecap="round"
          strokeDasharray={`${len * frac} ${len}`}
          style={{ filter: "drop-shadow(0 0 6px rgb(43 147 220 / 0.8))" }}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className="text-[30px] font-bold tnum leading-none grad-num">{Math.round(frac * 100)}%</p>
      </div>
    </div>
  );
}

function Ticket({
  view,
  s,
  onBack,
}: {
  view: Extract<CheckInResult, { kind: "ok" | "already" }>;
  s: DemoState;
  onBack: () => void;
}) {
  const ok = view.kind === "ok";
  const st = view.student;
  const time = formatTime(view.checkin.at);
  const cols: [string, string][] = [
    ["Khu", st.zone ?? "–"],
    ["Hàng", st.row ? pad2(st.row) : "–"],
    ["Ghế", st.seat ? pad2(st.seat) : "–"],
  ];
  const total = s.students.length;
  const inside = s.students.filter((x) => s.checkins[x.mssv]).length;
  return (
    <div className="space-y-4">
      {/* ve la phan chinh cua man hinh nay */}
      <article role="status" className="glow-card rise overflow-hidden">
        <div className="px-5 pt-5 pb-6">
          <div className="flex items-center justify-between gap-3">
            <p className={`flex items-center gap-2.5 text-[15px] font-medium ${ok ? "text-[#86efac]" : "text-[#fcd34d]"}`}>
              <span className={`${ok ? "ok-ring" : "warn-ring"} w-8 h-8`}>
                {ok ? <CheckIcon className="w-4 h-4" /> : <AlertIcon className="w-4 h-4" />}
              </span>
              {ok ? `Đã check-in lúc ${time}` : `Bạn đã check-in lúc ${time}`}
            </p>
          </div>
          <p className="soar-headline text-[32px] mt-5">{st.name}</p>
          <p className="mt-1 text-[var(--soar-text-2)] tnum">MSSV {st.mssv}</p>
          <dl className="mt-6 grid grid-cols-3 gap-2.5">
            {cols.map(([k, v]) => (
              <div key={k} className="glass-inset px-3 pt-3 pb-3.5 text-center">
                <dt className="text-[13px] text-[var(--soar-text-2)]">{k}</dt>
                <dd className="mt-1 text-[48px] font-bold tnum leading-none grad-num">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        {/* duong xe ve */}
        <div className="relative h-0 border-t border-dashed border-white/15 mx-5" aria-hidden>
          <span className="absolute -left-8 -top-3 w-6 h-6 rounded-full bg-[var(--soar-bg)] shadow-[inset_-1px_0_0_rgb(120_190_240/0.55)]" />
          <span className="absolute -right-8 -top-3 w-6 h-6 rounded-full bg-[var(--soar-bg)] shadow-[inset_1px_0_0_rgb(120_190_240/0.55)]" />
        </div>
        <div className="px-5 pt-5 pb-5">
          <p className="text-sm font-semibold text-center">Vị trí trong hội trường</p>
          <p className="text-[13px] text-center text-[var(--soar-text-2)]">Ghế của bạn là chấm đỏ, thanh sáng là sân khấu</p>
          <div className="mt-4 glass-inset p-4">
            <HallMap s={s} mode="locate" tone="dark" highlight={hasSeat(st) ? st : undefined} dot={8} gap={3} />
          </div>
        </div>
      </article>

      {total > 0 && (
        <section className="glass rise p-5">
          <div className="text-center">
            <p className="text-sm font-semibold">Hội trường đang lấp đầy</p>
            <p className="text-[13px] text-[var(--soar-text-2)]">cập nhật trực tiếp khi có người check-in</p>
          </div>
          <div className="mt-4">
            <Gauge value={inside} total={total} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 text-center">
            <div className="glass-inset py-3">
              <p className="text-[13px] text-[var(--soar-text-2)]">Đã vào</p>
              <p className="text-2xl font-bold tnum mt-0.5">{inside}</p>
            </div>
            <div className="glass-inset py-3">
              <p className="text-[13px] text-[var(--soar-text-2)]">Tổng số</p>
              <p className="text-2xl font-bold tnum mt-0.5">{total}</p>
            </div>
          </div>
        </section>
      )}

      <p className="text-[15px] text-[var(--soar-text-2)] text-center px-4">
        {ok ? "Giữ màn hình này nếu lễ tân cần kiểm tra." : "Lượt này không được ghi thêm. Nếu bạn chưa từng check-in, báo ngay cho lễ tân."}
      </p>
      <button onClick={onBack} className="btn-ghost w-full py-3.5">
        Check-in cho người khác
      </button>
    </div>
  );
}

function Notice({ tone, title, body }: { tone: "warn" | "bad"; title: string; body: string }) {
  const ring = tone === "warn" ? "warn-ring" : "bad-ring";
  const Icon = tone === "warn" ? AlertIcon : XIcon;
  return (
    <div role="alert" className="glass p-6 rise">
      <span className={`${ring} w-11 h-11`}><Icon className="w-5 h-5" /></span>
      <p className="mt-4 text-xl font-semibold">{title}</p>
      <p className="mt-2 text-[var(--soar-text-2)]">{body}</p>
    </div>
  );
}
