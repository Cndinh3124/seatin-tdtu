import { Suspense } from "react";
import AdminClient from "./AdminClient";

export default function Page() {
  return (
    <Suspense fallback={<div className="flex-1 min-h-screen bg-paper" />}>
      <AdminClient />
    </Suspense>
  );
}
