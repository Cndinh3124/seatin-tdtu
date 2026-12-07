"use client";

import Image from "next/image";
import { photoUrl } from "@/lib/store";
import { initials } from "./Brand";

/**
 * Anh sinh vien neu da tai len, khong thi hien chu cai dau cua ho ten.
 * className quyet dinh kich thuoc, bo goc va mau nen o chu cai.
 */
export default function StudentPhoto({ eid, mssv, src, name, v, className = "" }: { eid: string; mssv?: string; src?: string; name: string; v?: number; className?: string }) {
  // src dung cho man hinh san khau (anh theo thu tu), con lai lay theo MSSV
  const url = src ?? (mssv && v ? photoUrl(eid, mssv, v) : undefined);
  return (
    <span className={`relative grid place-items-center overflow-hidden shrink-0 ${className}`}>
      {v && url ? (
        <Image src={url} alt={name} fill unoptimized sizes="400px" className="object-cover" />
      ) : (
        <span aria-hidden>{initials(name)}</span>
      )}
    </span>
  );
}
