import { Suspense } from "react";
import type { Viewport } from "next";
import HonorClient from "./HonorClient";

export const viewport: Viewport = { themeColor: "#061a30" };

export default function Page() {
  return (
    <Suspense fallback={<div className="stage-bg flex-1 min-h-screen" />}>
      <HonorClient />
    </Suspense>
  );
}
