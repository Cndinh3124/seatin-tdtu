export type Student = {
  mssv: string;
  name: string;
  unit?: string;
  email?: string;
  /** trong cho toi khi BTC xep ghe hoac sinh vien tu chon */
  zone?: string;
  row?: number;
  seat?: number;
  /** sinh vien khong co trong file import, tu nhap MSSV + ho ten khi check-in */
  selfRegistered?: boolean;
};

export type Seated = Student & { zone: string; row: number; seat: number };
export const hasSeat = (s: Student): s is Seated => !!s.zone && !!s.row && !!s.seat;
export const seatKey = (p: { zone: string; row: number; seat: number }) => `${p.zone}-${p.row}-${p.seat}`;

/** assigned: BTC xep het. choose: sinh vien chua duoc xep thi tu chon. */
export type SeatMode = "assigned" | "choose";
/** mac dinh la ghe thuong; vip danh cho khach moi, blocked la BTC khoa */
export type SeatType = "vip" | "blocked";
export type Hold = { mssv: string; until: number };

export type CheckIn = {
  mssv: string;
  at: string; // gio dang ISO
  method: "qr" | "manual";
  by?: string;
};

export type AuditEntry = {
  at: string;
  actor: string;
  action: string;
  detail: string;
};

export type EventInfo = {
  id: string;
  name: string;
  hall: string;
  date: string; // YYYY-MM-DD
  start: string; // HH:mm
  end: string; // HH:mm
  lateAfterMinutes: number;
  seatMode: SeatMode;
  holdMinutes: number;
};

/** Vat the tren so do ngoai ghe. Toa do theo pixel cua so do (1 ghe = 44). */
export type FixtureType = "stage" | "wall" | "exit" | "toilet" | "door" | "desk";
export type Fixture = { id: string; type: FixtureType; x: number; y: number; w: number; h: number; label?: string };

/**
 * Mot khu ghe ve tren luoi o. Moi dong cua rows la mot hang: "#" la ghe, "." la o trong.
 * Hang va ghe chi dem o co ghe: hang trong khong co so, ghe danh so tu trai qua phai.
 * Ma ghe van la `${name}-${hang}-${ghe}`.
 */
export type Section = {
  /** ma noi bo, khong doi khi doi ten khu */
  id: string;
  /** ten khu hien thi va dung trong ma ghe, vi du "A" */
  name: string;
  /** vi tri o tren cung ben trai, tinh theo o luoi */
  x: number;
  y: number;
  rows: string[];
  /** so cua hang dau tien, mac dinh 1 (de hang 5 o moi khu ngang nhau) */
  firstRow?: number;
};

export type HallLayout = {
  sections: Section[];
  fixtures?: Fixture[];
};

/** Nhom ghe danh rieng, thuong la mot khoa. Sinh vien thuoc nhom khi cot lop/khoa trung ten nhom. */
export type SeatGroup = { id: string; name: string; color: string };

/** Mot luot vinh danh: mot sinh vien (ca nhan) hoac nhieu sinh vien (nhom). */
export type HonorTurn = { id: string; title: string; note?: string; mssv: string[] };

/** Noi dung man hinh vinh danh dang chieu, chi gom thong tin can hien len san khau. */
export type StageView = {
  turnId: string;
  index: number; // thu tu luot, dem tu 1
  total: number;
  title: string;
  note?: string;
  /** photo: so phien ban anh (de trinh duyet tai lai khi doi anh), khong co la chua co anh */
  people: { name: string; mssv: string; unit?: string; zone?: string; row?: number; seat?: number; photo?: number }[];
};

export type DemoState = {
  version: 2;
  event: EventInfo;
  layout: HallLayout;
  students: Student[];
  checkins: Record<string, CheckIn>;
  audit: AuditEntry[];
  /** ma ghe -> loai; khong co nghia la ghe thuong */
  seatTypes: Record<string, SeatType>;
  /** nhom ghe (khoa) cua su kien */
  groups: SeatGroup[];
  /** ma ghe -> id nhom; ghe khong co trong day thi ai cung chon duoc */
  seatGroups: Record<string, string>;
  /** ma ghe -> luot giu tam khi sinh vien dang chon */
  holds: Record<string, Hold>;
  settings: {
    rotatingQr: boolean;
    rotateSeconds: number;
    /** cho sinh vien ngoai danh sach tu dang ky khi check-in */
    allowSelfRegister?: boolean;
    /** man hinh vinh danh: hien so do ghe nho o goc duoi (mac dinh tat) */
    honorShowMap?: boolean;
    /** do toi lop phu tren anh nen vinh danh, 0-90 (%), mac dinh 55 */
    honorDim?: number;
    /** nhan nho phia tren ten giai; khong dat la "Vinh danh", chuoi rong la an */
    honorKicker?: string;
    /** mau chu chinh tren man hinh vinh danh (#rrggbb), mac dinh trang */
    honorText?: string;
    /** mau nhan va diem nhan (#rrggbb), mac dinh vang */
    honorAccent?: string;
    /** co logo su kien o giua man hinh vinh danh, 40-250 (%), mac dinh 100 */
    honorLogoScale?: number;
    /** co logo truong o goc trai man hinh vinh danh, 40-250 (%), mac dinh 100 */
    honorSchoolLogoScale?: number;
  };
  /** cac luot vinh danh theo thu tu; ban cu chua co thi coi la rong */
  honors?: HonorTurn[];
  /** id luot dang chieu len man hinh vinh danh, null la man hinh cho */
  honorLive?: string | null;
  /** MSSV -> thoi diem tai anh len (dung lam phien ban anh) */
  photos?: Record<string, number>;
  /** thoi diem tai anh nen man hinh vinh danh (phien ban anh), khong co la dung nen mac dinh */
  honorBg?: number;
  /** thoi diem tai logo chuong trinh (PNG), thay logo truong tren man hinh vinh danh */
  honorLogo?: number;
  /** chi co o ban cong khai: noi dung luot dang chieu */
  stage?: StageView | null;
};
