import type { CheckIn, DemoState, SeatType, Student } from "./types.js";
import { hasSeat } from "./types.js";
import { defaultLayout } from "./layout.js";
import { todayYMD } from "./text.js";

const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Huỳnh", "Phan", "Vũ", "Võ", "Đặng", "Bùi", "Đỗ", "Hồ", "Ngô", "Dương", "Lý"];
const DEM = ["Văn", "Thị", "Minh", "Ngọc", "Quốc", "Thanh", "Gia", "Hoài", "Đức", "Thu", "Bảo", "Anh", "Hữu", "Khánh"];
const TEN = ["An", "Bình", "Châu", "Dũng", "Duy", "Giang", "Hà", "Hải", "Hiếu", "Hòa", "Hùng", "Huy", "Khang", "Khoa", "Lan", "Linh", "Long", "Mai", "My", "Nam", "Ngân", "Nhi", "Phát", "Phúc", "Quân", "Quỳnh", "Sơn", "Tâm", "Thảo", "Thắng", "Trang", "Trí", "Trinh", "Tú", "Tuấn", "Uyên", "Vy", "Yến"];
const UNITS = ["23050201", "23050202", "23040101", "23H50301", "22050101", "23070201", "23DH0101"];

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export const DEMO_STUDENT = { mssv: "52300123", name: "Nguyễn Văn An" }; // da duoc BTC xep ghe
export const DEMO_CHOOSER = { mssv: "52300456", name: "Trần Thị Bình" }; // chua co ghe: tu chon

export function createSeed(): DemoState {
  const r = rng(20261205);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const zones = ["A", "B", "C", "D"];
  const rows = 6;
  const seatsPerRow = 10;
  const students: Student[] = [];
  const used = new Set<string>([DEMO_STUDENT.mssv, DEMO_CHOOSER.mssv]);
  const newMssv = () => {
    let mssv: string;
    do {
      mssv = `5${pick(["2", "2", "1"])}${pick(["2", "3"])}0${String(Math.floor(r() * 9000) + 1000)}`;
    } while (used.has(mssv));
    used.add(mssv);
    return mssv;
  };
  const person = (extra: Partial<Student> = {}): Student => {
    const mssv = newMssv();
    return { mssv, name: `${pick(HO)} ${pick(DEM)} ${pick(TEN)}`, unit: pick(UNITS), email: `${mssv}@student.tdtu.edu.vn`, ...extra };
  };

  // Hang dau khu A, B danh cho khach moi; vai ghe khoa de dat may quay.
  const seatTypes: Record<string, SeatType> = {};
  for (const z of ["A", "B"]) for (let seat = 1; seat <= seatsPerRow; seat++) seatTypes[`${z}-1-${seat}`] = "vip";
  for (const k of ["C-6-1", "C-6-2", "D-6-9", "D-6-10"]) seatTypes[k] = "blocked";

  for (const zone of zones) {
    for (let row = 1; row <= rows; row++) {
      for (let seat = 1; seat <= seatsPerRow; seat++) {
        if (seatTypes[`${zone}-${row}-${seat}`]) continue;
        if (r() < 0.2) continue; // de trong cho sinh vien tu chon ghe
        students.push(person({ zone, row, seat }));
      }
    }
  }
  // Sinh vien demo co dinh, chua check-in.
  const demoIdx = students.findIndex((s) => s.zone === "B" && s.row === 3);
  students[demoIdx] = { ...students[demoIdx], ...DEMO_STUDENT, email: `${DEMO_STUDENT.mssv}@student.tdtu.edu.vn` };
  // Dang ky nhung chua co ghe: o che do "choose" se tu chon khi check-in.
  students.push({ ...DEMO_CHOOSER, unit: "23050201", email: `${DEMO_CHOOSER.mssv}@student.tdtu.edu.vn` });
  for (let i = 0; i < 22; i++) students.push(person());

  // Su kien demo "dang dien ra": bat dau ~30 phut truoc, mo cua truoc do 30 phut.
  const date = todayYMD();
  const nowMs = Date.now();
  const FIVE = 5 * 60_000;
  const startMs = Math.round((nowMs - 30 * 60_000) / FIVE) * FIVE;
  const base = startMs - 30 * 60_000;
  const hhmm = (ms: number) => {
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const maxMinutes = Math.max(5, (nowMs - base) / 60_000 - 2);
  const checkins: Record<string, CheckIn> = {};
  for (const s of students) {
    if (s.mssv === DEMO_STUDENT.mssv || !hasSeat(s)) continue;
    if (r() < 0.68) {
      // nguoi den dong nhat vai phut truoc gio bat dau
      const minutes = Math.min(maxMinutes, Math.max(0, 25 + (r() + r() + r() - 1.5) * 30));
      const manual = r() < 0.06;
      checkins[s.mssv] = {
        mssv: s.mssv,
        at: new Date(base + minutes * 60_000 + Math.floor(r() * 60) * 1000).toISOString(),
        method: manual ? "manual" : "qr",
        ...(manual ? { by: pick(["Lễ tân cửa 1", "Lễ tân cửa 2"]) } : {}),
      };
    }
  }

  return {
    version: 2,
    event: {
      id: "hoithao-huongnghiep-2026",
      name: "Hội thảo Hướng nghiệp & Việc làm 2026",
      hall: "Hội trường A",
      date,
      start: hhmm(startMs),
      end: hhmm(startMs + 210 * 60_000),
      lateAfterMinutes: 15,
      seatMode: "choose",
      holdMinutes: 5,
    },
    layout: defaultLayout({ zones: zones.length, rows, seatsPerRow }),
    students,
    checkins,
    audit: [
      {
        at: new Date(base - 15 * 60_000).toISOString(),
        actor: "Admin",
        action: "Import danh sách",
        detail: `${students.length} sinh viên, 0 lỗi`,
      },
    ],
    seatTypes,
    groups: [],
    seatGroups: {},
    holds: {},
    settings: { rotatingQr: true, rotateSeconds: 30 },
  };
}

