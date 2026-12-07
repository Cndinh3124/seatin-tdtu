import { CheckIcon } from "@/components/Icons";

/* Hoi truong minh hoa: cac hang ghe xep hinh quat quanh san khau.
   Trang thai ghe tinh tu chi so (khong dung Math.random) de server va client ve giong nhau. */
const CX = 240;
const CY = 26;
const ROWS = 8;
const STEP = 19; // khoang cach giua hai ghe theo cung tron
const AISLE = 0.31; // goc (rad) cua hai loi di

type Seat = { x: number; y: number; state: "on" | "off" | "fill"; delay: number };

function buildSeats(): Seat[] {
  const seats: Seat[] = [];
  let i = 0;
  for (let r = 0; r < ROWS; r++) {
    const R = 74 + r * 25;
    const span = 0.98;
    const da = STEP / R;
    for (let a = -span; a <= span + 1e-6; a += da) {
      // chua loi di de chia thanh ba khu
      if (Math.abs(Math.abs(a) - AISLE) < 9 / R) continue;
      const h = (i * 37 + r * 11) % 23;
      const state = h < 12 ? "on" : h < 16 ? "fill" : "off";
      seats.push({ x: CX + R * Math.sin(a), y: CY + R * Math.cos(a), state, delay: (h * 0.53) % 9 });
      i++;
    }
  }
  return seats;
}

const SEATS = buildSeats();
// ghe vua co nguoi vao: nhap nhay do
const PING = SEATS[Math.floor(SEATS.length * 0.42)];

export default function HeroScene() {
  return (
    <div className="relative h-full min-h-[260px] w-full">
      <svg viewBox="0 0 480 300" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet" aria-hidden>
        <defs>
          <radialGradient id="stage-glow" cx="50%" cy="0%" r="70%">
            <stop offset="0%" stopColor="#ffc93c" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#ffc93c" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse cx={CX} cy={CY} rx="220" ry="150" fill="url(#stage-glow)" />
        <path d={`M ${CX - 54} ${CY} A 54 40 0 0 0 ${CX + 54} ${CY} Z`} fill="rgb(255 255 255 / 0.1)" stroke="rgb(255 255 255 / 0.25)" />
        <text x={CX} y={CY + 18} textAnchor="middle" fontSize="9" letterSpacing="2" fill="rgb(255 255 255 / 0.6)" fontWeight="600">
          SÂN KHẤU
        </text>
        {SEATS.map((s, k) => (
          <circle
            key={k}
            cx={s.x.toFixed(1)}
            cy={s.y.toFixed(1)}
            r="6.2"
            className={s.state === "fill" ? "hero-seat-fill" : undefined}
            style={s.state === "fill" ? { animationDelay: `${s.delay.toFixed(2)}s` } : undefined}
            fill={s.state === "on" ? "#2b8fd9" : "rgb(255 255 255 / 0.13)"}
          />
        ))}
        <circle cx={PING.x} cy={PING.y} r="6.2" fill="#de412e" />
        <circle cx={PING.x} cy={PING.y} r="6.2" fill="none" stroke="#de412e" strokeWidth="2" className="hero-ping" />
      </svg>

      

    </div>
  );
}
