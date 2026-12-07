import { Suspense } from "react";
import type { Viewport } from "next";
import CheckinClient from "./CheckinClient";

export const viewport: Viewport = { themeColor: "#020d1a" };

export default function Page() {
  return (
    <Suspense fallback={<div className="soar flex-1 min-h-screen" />}>
      <CheckinClient />
    </Suspense>
  );
}
