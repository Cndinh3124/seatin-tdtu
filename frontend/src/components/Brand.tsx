"use client";

import Image from "next/image";
import Link from "next/link";
import { logout, ROLE_LABEL, type StaffUser } from "@/lib/auth";
import { LogoutIcon } from "./Icons";

/** Logo TDTU (anh nen trang). Tren nen toi thi boc trong o trang .logo-chip. */
export function Logo({ className = "h-10", onDark = false, priority = false }: { className?: string; onDark?: boolean; priority?: boolean }) {
  const img = <Image src="/tdtu-logo.png" alt="Trường Đại học Tôn Đức Thắng" width={600} height={331} priority={priority} className={`${className} w-auto`} />;
  return onDark ? <span className="logo-chip">{img}</span> : img;
}

/** Logo kem ten ung dung, bam vao ve danh sach su kien. */
export function BrandLink({ sub = "Bảng điều khiển" }: { sub?: string }) {
  return (
    <Link href="/" className="flex items-center gap-3 shrink-0" title="Danh sách sự kiện">
      <Logo className="h-10 rounded-md bg-white p-0.5" priority />
      <span className="hidden sm:block leading-tight border-l border-line pl-3">
        <span className="block font-extrabold text-xl text-hall-deep">SeatIn</span>
        <span className="block text-[13px] text-muted">{sub}</span>
      </span>
    </Link>
  );
}

export async function signOut() {
  await logout().catch(() => {});
  window.location.replace("/login");
}

/** Hai chu cai dau cua ho ten de lam anh dai dien. */
export function initials(name: string) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "?";
  return ((w.length > 1 ? w[0][0] : "") + w[w.length - 1][0]).toUpperCase();
}

/** Anh dai dien, ten, quyen va nut dang xuat (an nut khi da co nut o thanh ben). */
export function UserChip({ user, showSignOut = true }: { user: StaffUser; showSignOut?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 rounded-full bg-white pl-1 pr-1.5 py-1 shadow-[0_0_0_1px_var(--color-line)]">
      <span className="grid place-items-center w-8 h-8 rounded-full bg-hall text-white text-xs font-bold" aria-hidden>
        {initials(user.name)}
      </span>
      <span className="hidden sm:block leading-tight pr-1">
        <span className="block text-sm font-semibold">{user.name}</span>
        <span className="block text-xs text-muted">{ROLE_LABEL[user.role]}</span>
      </span>
      {showSignOut && (
        <button onClick={signOut} className="grid place-items-center w-8 h-8 rounded-full text-muted hover:bg-red-soft hover:text-tdt-red" aria-label="Đăng xuất" title="Đăng xuất">
          <LogoutIcon className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
