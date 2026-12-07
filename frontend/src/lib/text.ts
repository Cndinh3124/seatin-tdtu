export function normalizeName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function pad2(n: number | string): string {
  return String(n).padStart(2, "0");
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatDateVN(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
}

export function seatLabel(s: { zone: string; row: number; seat: number }) {
  return `Khu ${s.zone} · Hàng ${pad2(s.row)} · Ghế ${pad2(s.seat)}`;
}

export function todayYMD(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** "A-03-02", hoac chu thay the khi sinh vien chua co ghe */
export function seatCode(s: { zone?: string; row?: number; seat?: number }, none = "Chưa có ghế"): string {
  return s.zone && s.row && s.seat ? `${s.zone}-${pad2(s.row)}-${pad2(s.seat)}` : none;
}
