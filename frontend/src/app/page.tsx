"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { resetDemo, useEventList, type EventSummary } from "@/lib/store";
import { useStaff, type StaffUser } from "@/lib/auth";
import { BrandLink, UserChip } from "@/components/Brand";
import { DEMO_CHOOSER, DEMO_STUDENT } from "@/lib/demo";
import { ArrowRightIcon, DownloadIcon, KeyIcon, PhoneIcon, PlusIcon, QrIcon } from "@/components/Icons";
import CreateEvent from "./CreateEvent";

/** Trang chu cua BTC: phai dang nhap. Admin tao su kien, le tan chi xem va mo su kien. */
export default function Home() {
  const user = useStaff();
  const router = useRouter();
  useEffect(() => {
    if (user === null) router.replace("/login");
  }, [user, router]);
  if (!user) return <div className="flex-1 min-h-screen bg-paper" />;
  return <EventList user={user} />;
}

function EventList({ user }: { user: StaffUser }) {
  const events = useEventList();
  const [creating, setCreating] = useState(false);
  const isAdmin = user.role === "admin";

  return (
    <div className="flex-1 min-h-screen bg-paper">
      <header className="sticky top-0 z-30 bg-paper/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-[4.5rem] flex items-center gap-3">
          <BrandLink sub="Danh sách sự kiện" />
          <span className="ml-auto">
            <UserChip user={user} />
          </span>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-3 pb-10">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] sm:text-[32px] font-bold leading-tight">Sự kiện</h1>
            <p className="mt-1 text-body">{events ? `${events.length} sự kiện · chọn một sự kiện để mở bảng điều khiển.` : "Đang tải danh sách sự kiện."}</p>
          </div>
          {isAdmin && (
            <div className="flex gap-2">
              <Link href="/accounts" className="btn-soft px-5 py-2.5 text-sm">
                <KeyIcon className="w-4 h-4" /> Tài khoản BTC
              </Link>
              <button onClick={() => setCreating(true)} className="btn-primary px-5 py-2.5 text-sm">
                <PlusIcon className="w-4 h-4" /> Tạo sự kiện
              </button>
            </div>
          )}
        </div>

        {!events ? (
          <div className="card mt-6 h-40 animate-pulse" />
        ) : events.length === 0 ? (
          <div className="card mt-6 p-8 text-center text-body">
            Chưa có sự kiện nào.{isAdmin ? " Bấm “Tạo sự kiện” để bắt đầu." : ""}
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {events.map((e) => (
              <EventRow key={e.id} e={e} />
            ))}
          </div>
        )}

        <section className="card mt-8 p-6 max-w-3xl text-[16px] text-body leading-relaxed space-y-3">
          <h2 className="text-lg font-semibold text-ink">Thử bản demo</h2>
          <p>
            Trong sự kiện mẫu, sinh viên đã được xếp ghế: MSSV <b className="text-ink tnum">{DEMO_STUDENT.mssv}</b>, họ tên <b className="text-ink">{DEMO_STUDENT.name}</b>.
          </p>
          <p>
            Sinh viên tự chọn ghế: MSSV <b className="text-ink tnum">{DEMO_CHOOSER.mssv}</b>, họ tên <b className="text-ink">{DEMO_CHOOSER.name}</b>.
          </p>
          <p>
            <a href="/samples/danh-sach-10-sinh-vien.xlsx" download className="inline-flex items-center gap-1.5 font-semibold text-hall hover:underline underline-offset-4">
              <DownloadIcon className="w-4 h-4" /> Tải file danh sách mẫu
            </a>{" "}
            để thử mục Import.
          </p>
        </section>

        {isAdmin && (
          <p className="mt-10 text-sm text-muted">
            Bản demo: dữ liệu lưu trên máy chủ backend, mọi máy dùng chung.{" "}
            <button
              onClick={() => {
                if (!confirm("Xóa tất cả sự kiện và tạo lại một sự kiện mẫu?")) return;
                localStorage.removeItem("tdtu-checkin-lock");
                resetDemo().catch((e) => alert(e.message));
              }}
              className="text-hall font-medium hover:underline underline-offset-4"
            >
              Khôi phục dữ liệu mẫu
            </button>
          </p>
        )}
      </main>

      {creating && <CreateEvent onClose={() => setCreating(false)} />}
    </div>
  );
}

type Phase = "upcoming" | "live" | "ended";

/** Sap dien ra / dang check-in (tu 60 phut truoc gio bat dau toi gio ket thuc) / da ket thuc. */
function phaseOf(e: EventSummary, now: number): Phase {
  const at = (hhmm: string) => new Date(`${e.date}T${hhmm}:00`).getTime();
  if (now > at(e.end)) return "ended";
  if (now >= at(e.start) - 60 * 60_000) return "live";
  return "upcoming";
}

const PHASE_LABEL: Record<Phase, string> = { upcoming: "Sắp diễn ra", live: "Đang check-in", ended: "Đã kết thúc" };
const PHASE_TONE: Record<Phase, string> = { upcoming: "bg-hall-soft text-hall", live: "bg-ok-soft text-ok", ended: "bg-paper text-muted" };

function EventRow({ e }: { e: EventSummary }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  const phase = phaseOf(e, now);
  const pct = Math.round((e.checked / Math.max(e.total, 1)) * 100);
  const [y, m, d] = e.date.split("-");
  const q = `?e=${encodeURIComponent(e.id)}`;
  return (
    <article className={`card p-5 sm:p-6 grid gap-6 md:grid-cols-[auto_minmax(0,1fr)_15rem] md:items-center ${phase === "ended" ? "opacity-80" : ""}`}>
      <div className={`flex md:flex-col items-baseline md:items-center md:justify-center gap-2 md:gap-0.5 rounded-2xl px-4 py-3 md:w-24 md:h-24 ${phase === "live" ? "stat-hero" : "bg-paper"}`}>
        <span className="kpi text-[34px]">{d}</span>
        <span className={`text-xs ${phase === "live" ? "text-white/80" : "text-muted"}`}>Th{Number(m)}/{y}</span>
      </div>

      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 text-sm text-body">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${PHASE_TONE[phase]}`}>
            {phase === "live" && <span className="live-dot w-1.5 h-1.5 rounded-full bg-ok" aria-hidden />}
            {PHASE_LABEL[phase]}
          </span>
          <span className="tabular-nums">{e.start}–{e.end}</span> · {e.hall}
        </p>
        <Link href={`/admin${q}`} className="mt-2 block text-[22px] font-bold leading-snug tracking-[-0.02em] hover:text-hall">
          {e.name}
        </Link>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`/admin${q}`} className="btn-primary px-4 py-2 text-sm">
            Mở bảng điều khiển <ArrowRightIcon />
          </Link>
          <Link href={`/present${q}`} target="_blank" className="btn-soft px-4 py-2 text-sm">
            <QrIcon className="w-4 h-4" /> Màn hình QR
          </Link>
          <Link href={`/checkin${q}&demo=1`} className="btn-soft px-4 py-2 text-sm">
            <PhoneIcon className="w-4 h-4" /> Trang sinh viên
          </Link>
        </div>
      </div>

      <div className="rounded-2xl bg-paper/70 p-4">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm text-muted">Đã vào</p>
          <span className="delta delta-up">{pct}%</span>
        </div>
        <p className="kpi mt-2 text-[30px]">
          {e.checked}
          <span className="unit text-lg"> / {e.total}</span>
        </p>
        <div className="mt-3 h-1.5 rounded-full bg-white overflow-hidden" aria-hidden>
          <div className="h-full rounded-full bg-hall" style={{ width: `${pct}%` }} />
        </div>
      </div>
    </article>
  );
}
