import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, Big_Shoulders } from "next/font/google";
import "./globals.css";

const body = Be_Vietnam_Pro({
  variable: "--font-body",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

// Font chu hep kieu bien chi dan hoi truong (Khu A · Hang 03), dung cho so, ma ghe, tieu de.
const display = Big_Shoulders({
  variable: "--font-sign",
  subsets: ["latin", "vietnamese"],
});

export const metadata: Metadata = {
  title: "SeatIn – Check-in & xếp chỗ sự kiện",
  description: "Prototype giao diện hệ thống check-in sự kiện bằng QR cho sinh viên TDTU",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f2547",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
