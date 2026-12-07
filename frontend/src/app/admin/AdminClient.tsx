"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDemo, useEventList } from "@/lib/store";
import { exportReport } from "@/lib/excel";
import { formatTime } from "@/lib/text";
import { useStaff, type StaffUser } from "@/lib/auth";
import { BrandLink, signOut, UserChip } from "@/components/Brand";
import { BellIcon, ChartIcon, CollapseIcon, HomeIcon, KeyIcon, LogIcon, LogoutIcon, MenuIcon, PhoneIcon, QrIcon, SearchIcon, SeatIcon, SettingsIcon, TrophyIcon, UploadIcon, UsersIcon } from "@/components/Icons";
import Overview, { type ListFilter } from "./Overview";
import StudentList from "./StudentList";
import SeatMap from "./SeatMap";
import ImportPanel from "./ImportPanel";
import AuditLog from "./AuditLog";
import Settings from "./Settings";
import Honors from "./Honors";

export type { Role } from "@/lib/auth";
const TABS = [
  { id: "overview", label: "Tổng quan", desc: "Số liệu theo thời gian thực: lấp đầy, lượt vào, khu vực được chọn nhiều.", Icon: ChartIcon, roles: ["admin", "reception"] },
  { id: "map", label: "Quản lý sơ đồ", desc: "Ghế đã có người, đang giữ, khách mời, khóa. Chọn ghế để đổi loại.", Icon: SeatIcon, roles: ["admin", "reception"] },
  { id: "list", label: "Danh sách sinh viên", desc: "Tìm, lọc, check-in hộ, đổi ghế hoặc hủy lượt check-in.", Icon: UsersIcon, roles: ["admin", "reception"] },
  { id: "honor", label: "Vinh danh", desc: "Soạn các lượt vinh danh cá nhân hoặc nhóm, rồi chiếu lần lượt lên màn hình sân khấu.", Icon: TrophyIcon, roles: ["admin", "reception"] },
  { id: "import", label: "Import danh sách", desc: "Tải file Excel hoặc CSV. Hệ thống kiểm tra từng dòng trước khi lưu.", Icon: UploadIcon, roles: ["admin"] },
  { id: "log", label: "Nhật ký", desc: "Ai đã check-in hộ, đổi ghế, đổi cài đặt hoặc import, và vào lúc nào.", Icon: LogIcon, roles: ["admin"] },
  { id: "settings", label: "Cài đặt", desc: "Chế độ xếp ghế, thời gian giữ ghế, mã QR.", Icon: SettingsIcon, roles: ["admin"] },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** Kiem tra dang nhap truoc, chi mo luong du lieu admin khi da co tai khoan BTC. */
export default function AdminPage() {
  const user = useStaff();
  const router = useRouter();
  const eid = useSearchParams().get("e");
  useEffect(() => {
    if (user === null) router.replace("/login");
    else if (user && !eid) router.replace("/"); // chua chon su kien: ve danh sach
  }, [user, eid, router]);
  if (!user || !eid) return <div className="flex-1" />;
  return <Dashboard user={user} eid={eid} />;
}

function Dashboard({ user, eid }: { user: StaffUser; eid: string }) {
  const s = useDemo(eid, "admin");
  const events = useEventList();
  const role = user.role;
  // ?tab=import khi vua tao su kien; tab khong hop le se ve tab dau tien
  const initialTab = useSearchParams().get("tab");
  const [tab, setTab] = useState<TabId>(() => (initialTab ?? "overview") as TabId);
  const [query, setQuery] = useState("");
  // nho trang thai mo rong thanh ben giua cac lan mo trang
  const [wide, setWide] = useState(() => localStorage.getItem("rail-wide") === "1");
  const [search, setSearch] = useState<{ q: string; n: number; status?: ListFilter }>({ q: "", n: 0 });

  if (events && !events.some((e) => e.id === eid))
    return (
      <main className="flex-1 min-h-screen bg-paper grid place-items-center p-6 text-center">
        <p className="text-xl text-body">
          Không tìm thấy sự kiện này, có thể đã bị xóa.{" "}
          <Link href="/" className="font-semibold text-hall hover:underline">Về danh sách sự kiện</Link>
        </p>
      </main>
    );
  if (!s) return <div className="flex-1" />;
  const visible = TABS.filter((t) => (t.roles as readonly string[]).includes(role));
  const current = visible.find((t) => t.id === tab) ?? visible[0];

  const switchTab = (id: TabId) => {
    setTab(id);
    window.scrollTo({ top: 0 });
  };

  const toggleWide = () =>
    setWide((w) => {
      localStorage.setItem("rail-wide", w ? "0" : "1");
      return !w;
    });
  const qrHref = `/present?e=${encodeURIComponent(eid)}`;
  const checkinHref = `/checkin?e=${encodeURIComponent(eid)}`;

  return (
    <div className={`flex-1 min-h-screen bg-paper lg:grid ${wide ? "lg:grid-cols-[15rem_minmax(0,1fr)]" : "lg:grid-cols-[4.75rem_minmax(0,1fr)]"}`}>
      {/* Thanh ben trai: thu gon chi con icon, bam nut tren cung de mo rong hien chu */}
      <aside className={`hidden lg:flex flex-col sticky top-0 z-40 h-dvh py-5 gap-1.5 bg-white border-r border-line ${wide ? "px-3" : "items-center"}`}>
        <button
          onClick={toggleWide}
          className={`rail-btn mb-1 ${wide ? "wide" : ""}`}
          aria-expanded={wide}
          aria-label={wide ? "Thu gọn thanh bên" : "Mở rộng thanh bên"}
        >
          {wide ? <CollapseIcon /> : <MenuIcon />}
          <span className="lbl">Thu gọn</span>
          <span className="tip">Mở rộng</span>
        </button>
        <RailItem wide={wide} href="/" label="Danh sách sự kiện" Icon={HomeIcon} />
        <span className={`h-px bg-line my-2 ${wide ? "mx-2" : "w-6"}`} aria-hidden />
        <nav className="flex flex-col gap-1.5" aria-label="Mục quản lý (thanh bên)">
          {wide && <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted">Sự kiện</p>}
          {visible.map((t) => (
            <RailItem key={t.id} wide={wide} label={t.label} Icon={t.Icon} active={t.id === current.id} onClick={() => switchTab(t.id)} />
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-1.5">
          {role === "admin" && <RailItem wide={wide} href="/accounts" label="Tài khoản BTC" Icon={KeyIcon} />}
          <RailItem wide={wide} href={qrHref} external label="Màn hình QR" Icon={QrIcon} />
          <RailItem wide={wide} href={checkinHref} external label="Trang sinh viên" Icon={PhoneIcon} />
          <RailItem wide={wide} label="Đăng xuất" Icon={LogoutIcon} onClick={signOut} danger />
        </div>
      </aside>

      <div className="min-w-0">
        {/* Thanh tren cung: logo, tab dang vien thuoc, tim kiem, thong bao, tai khoan */}
        <header className="sticky top-0 z-30 bg-paper/85 backdrop-blur-md">
          <div className="px-4 sm:px-6 xl:px-8 h-[4.5rem] flex items-center gap-3">
            <BrandLink />

            <nav className="hidden min-[112rem]:flex mx-auto min-w-0 items-center gap-1 rounded-full bg-[#e2e8f0]/70 p-1" aria-label="Mục quản lý">
              {visible.map((t) => (
                <button key={t.id} onClick={() => switchTab(t.id)} aria-current={t.id === current.id ? "page" : undefined} className="pill-tab">
                  {t.label}
                </button>
              ))}
            </nav>

            <div className="ml-auto min-[112rem]:ml-0 flex items-center gap-2 shrink-0">
              <form
                role="search"
                className="relative hidden md:block"
                onSubmit={(e) => {
                  e.preventDefault();
                  setSearch((p) => ({ q: query, n: p.n + 1 }));
                  switchTab("list");
                }}
              >
                <label className="sr-only" htmlFor="quick-search">Tìm nhanh sinh viên theo MSSV hoặc họ tên</label>
                <SearchIcon className="w-[18px] h-[18px] absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  id="quick-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm sinh viên"
                  className="w-52 2xl:w-60 rounded-full bg-white pl-10 pr-4 py-2.5 text-sm outline-none shadow-[0_0_0_1px_var(--color-line)] focus:shadow-[0_0_0_1.5px_var(--color-hall-bright)]"
                />
              </form>
              <Notifications s={s} />
              <UserChip user={user} />
            </div>
          </div>
          {/* Tab: hang rieng ben duoi khi man hinh chua du rong de dat chung mot hang */}
          <div className="min-[112rem]:hidden px-4 sm:px-6 xl:px-8 pb-3">
            <nav className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-[#e2e8f0]/70 p-1" aria-label="Mục quản lý">
              {visible.map((t) => (
                <button key={t.id} onClick={() => switchTab(t.id)} aria-current={t.id === current.id ? "page" : undefined} className="pill-tab">
                  <t.Icon className="w-4 h-4" />
                  {t.label}
                </button>
              ))}
            </nav>
          </div>
        </header>

        <main className="px-4 sm:px-6 xl:px-8 pt-3 pb-10 max-w-[100rem]">
          {current.id !== "overview" && (
            <div className="mb-6">
              <h1 className="text-[28px] font-bold leading-tight">{current.label}</h1>
              <p className="mt-1 text-body">{current.desc}</p>
            </div>
          )}

          {current.id === "overview" && (
            <Overview
              s={s}
              user={user}
              qrHref={qrHref}
              onExport={role === "admin" ? () => exportReport(s) : undefined}
              onOpenList={(f) => {
                setSearch((p) => ({ q: "", n: p.n + 1, status: f }));
                switchTab("list");
              }}
              onOpenMap={() => switchTab("map")}
            />
          )}
          {current.id === "list" && <StudentList key={search.n} s={s} role={role} initialQuery={search.q} initialStatus={search.status} />}
          {current.id === "map" && <SeatMap s={s} canEdit={role === "admin"} />}
          {current.id === "honor" && <Honors s={s} canEdit={role === "admin"} />}
          {current.id === "import" && <ImportPanel s={s} />}
          {current.id === "log" && <AuditLog s={s} />}
          {current.id === "settings" && <Settings s={s} />}
        </main>
      </div>
    </div>
  );
}

type RailProps = {
  wide: boolean;
  label: string;
  Icon: (p: { className?: string }) => React.ReactNode;
  href?: string;
  external?: boolean;
  active?: boolean;
  danger?: boolean;
  onClick?: () => void;
};

/** Mot muc tren thanh ben: thu gon thi hien nhan khi re chuot, mo rong thi hien chu ben canh icon. */
function RailItem({ wide, label, Icon, href, external, active, danger, onClick }: RailProps) {
  const cls = `rail-btn ${wide ? "wide" : ""} ${danger ? "hover:!bg-red-soft hover:!text-tdt-red" : ""}`;
  const inner = (
    <>
      <Icon />
      <span className="lbl">{label}</span>
      <span className="tip">{label}</span>
    </>
  );
  if (href)
    return (
      <Link href={href} target={external ? "_blank" : undefined} className={cls} aria-label={wide ? undefined : label}>
        {inner}
      </Link>
    );
  return (
    <button onClick={onClick} aria-current={active ? "page" : undefined} className={cls} aria-label={wide ? undefined : label}>
      {inner}
    </button>
  );
}

/** Chuong: hoat dong moi nhat (check-in, chon ghe, thay doi cua admin). */
function Notifications({ s }: { s: NonNullable<ReturnType<typeof useDemo>> }) {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => s.audit.length + Object.keys(s.checkins).length);
  const ref = useRef<HTMLDivElement>(null);
  const byMssv = new Map(s.students.map((x) => [x.mssv, x]));
  const items = [
    ...Object.values(s.checkins).map((c) => ({ at: c.at, text: `${byMssv.get(c.mssv)?.name ?? c.mssv} đã check-in${c.method === "manual" ? " (lễ tân)" : ""}` })),
    ...s.audit.map((a) => ({ at: a.at, text: `${a.actor}: ${a.action} · ${a.detail}` })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);
  const total = s.audit.length + Object.keys(s.checkins).length;
  const unread = Math.max(0, total - seen);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => {
          setOpen((o) => !o);
          setSeen(total);
        }}
        aria-expanded={open}
        aria-label={unread ? `Thông báo, ${unread} mới` : "Thông báo"}
        className="icon-btn relative"
      >
        <BellIcon className="w-5 h-5" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 ring-2 ring-paper px-1 rounded-full bg-tdt-red text-white text-xs font-bold grid place-items-center tabular-nums">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="rise absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] card shadow-xl p-2 z-40">
          <p className="px-3 py-2 font-semibold">Hoạt động mới</p>
          <ul className="max-h-80 overflow-auto">
            {items.map((it, i) => (
              <li key={i} className="px-3 py-2.5 rounded-xl hover:bg-paper flex gap-3 text-[15px]">
                <span className="text-muted tabular-nums shrink-0">{formatTime(it.at)}</span>
                <span className="text-body">{it.text}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
