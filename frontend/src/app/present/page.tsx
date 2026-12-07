import { Suspense } from "react";
import PresentClient from "./PresentClient";

export default function Page() {
  return (
    <Suspense fallback={<div className="flex-1 min-h-screen bg-paper" />}>
      <PresentClient />
    </Suspense>
  );
}
