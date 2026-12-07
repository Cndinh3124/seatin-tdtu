import { Suspense } from "react";
import LoginClient from "./LoginClient";

export default function Page() {
  return (
    <Suspense fallback={<div className="flex-1 bg-paper" />}>
      <LoginClient />
    </Suspense>
  );
}
