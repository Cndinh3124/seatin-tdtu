import { Suspense } from "react";
import AccountsClient from "./AccountsClient";

export default function Page() {
  return (
    <Suspense fallback={<div className="flex-1 min-h-screen bg-paper" />}>
      <AccountsClient />
    </Suspense>
  );
}
