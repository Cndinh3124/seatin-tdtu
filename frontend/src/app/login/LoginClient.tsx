"use client";

import { useState } from "react";
import { login } from "@/lib/auth";
import { DownloadIcon, QrIcon, SeatIcon, XIcon } from "@/components/Icons";
import { Logo } from "@/components/Brand";
import HeroScene from "./HeroScene";

const FEATURES = [
  { icon: QrIcon, title: "QR tự đổi mã", sub: "Đổi mỗi 30 giây" },
  { icon: SeatIcon, title: "Sơ đồ ghế trực tiếp", sub: "Xếp theo khoa" },
  { icon: DownloadIcon, title: "Báo cáo Excel", sub: "Xuất một chạm" },
];

/** Dang nhap cho Ban to chuc (admin va le tan dung chung trang nay). */
export default function LoginClient() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
      // tai lai ca trang de bo du lieu cu cua phien truoc
      window.location.replace("/");
    } catch (err) {
      setError((err as Error).message || "Không kết nối được máy chủ.");
      setBusy(false);
    }
  }

  return (
    <main className="flex-1 min-h-screen bg-paper grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] gap-5 p-4 sm:p-5">
      {/* Khoi thuong hieu: xanh dam TDTU, chi hien day du tren man hinh rong */}
      <section className="hero-glass hero-login relative hidden lg:sticky lg:top-5 lg:flex lg:h-[calc(100svh-2.5rem)] flex-col gap-6 overflow-hidden rounded-[24px] text-white p-10">
        <div className="relative flex items-center justify-between">
          <Logo onDark className="h-12" priority />
          <span className="rounded-full border border-white/20 px-3 py-1 text-xs text-white/70">Dành cho Ban tổ chức</span>
        </div>

        <div className="relative">
          <p className="display text-[48px] xl:text-[56px]">
            Seat<span className="text-hall-bright">In</span><span className="text-tdt-red">.</span>
          </p>
          <p className="mt-2 text-[22px] font-semibold text-white/90">Đúng người - đúng chổ - đúng giờ</p>
          
        </div>

        <div className="relative flex-1 min-h-0">
          <HeroScene />
        </div>

        <ul className="relative grid grid-cols-3 gap-3 text-sm">
          {FEATURES.map(({ icon: Icon, title, sub }) => (
            <li key={title} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.06] px-3 py-3 xl:px-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-[#7cc4ff]">
                <Icon className="h-5 w-5" />
              </span>
              <span className="leading-tight">
                <span className="block font-semibold text-white/90">{title}</span>
                <span className="mt-0.5 hidden text-xs text-white/55 xl:block">{sub}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col items-center justify-center py-8">
        <div className="lg:hidden mb-6 flex flex-col items-center gap-3">
          <Logo className="h-14" priority />
          <p className="display text-[32px]">Seat<span className="text-hall">In</span><span className="text-tdt-red">.</span></p>
        </div>
        <form onSubmit={submit} className="card w-full max-w-md p-6 sm:p-8 space-y-5">
          <div>
            <p className="text-sm font-semibold text-hall">Ban tổ chức</p>
            <h1 className="mt-1 text-[28px] font-bold leading-tight">Đăng nhập</h1>
            <p className="mt-1 text-body">Dùng tài khoản admin hoặc lễ tân để vào bảng điều khiển.</p>
          </div>
          {error && (
            <div role="alert" className="rise rounded-2xl bg-bad-soft p-4 flex gap-3">
              <span className="icon-chip bg-white text-bad shrink-0"><XIcon className="w-4 h-4" /></span>
              <p className="text-[15px] text-bad font-semibold self-center">{error}</p>
            </div>
          )}
          <label className="block">
            <span className="text-sm font-medium text-body">Tên đăng nhập</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              required
              autoFocus
              className="field mt-1.5"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-body">Mật khẩu</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              className="field mt-1.5"
            />
          </label>
          <button disabled={busy} className="btn-primary w-full text-[17px] py-3.5">
            {busy ? "Đang đăng nhập" : "Đăng nhập"}
          </button>
          <p className="text-sm text-muted">Quên mật khẩu? Liên hệ ADMIN</p>
        </form>
      </div>
    </main>
  );
}
