import type { DemoState } from "@/lib/types";

export default function AuditLog({ s }: { s: DemoState }) {
  return (
    <div className="card overflow-auto max-h-[calc(100dvh-16rem)] overscroll-contain">
      <table className="w-full text-sm">
        <thead className="text-muted text-left sticky top-0 z-10 bg-white shadow-[inset_0_-1px_0_var(--color-line)]">
          <tr>
            <th className="px-4 py-3 font-medium">Thời gian</th>
            <th className="px-4 py-3 font-medium">Người thực hiện</th>
            <th className="px-4 py-3 font-medium">Hành động</th>
            <th className="px-4 py-3 font-medium">Chi tiết</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {s.audit.map((a, i) => (
            <tr key={i}>
              <td className="px-4 py-3 tabular-nums text-muted whitespace-nowrap">{new Date(a.at).toLocaleString("vi-VN")}</td>
              <td className="px-4 py-3">{a.actor}</td>
              <td className="px-4 py-3 font-medium">{a.action}</td>
              <td className="px-4 py-3 text-muted">{a.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="px-4 py-3 text-xs text-muted border-t border-line">
        Mọi check-in thủ công, hủy check-in, đổi ghế và import đều được ghi lại.
      </p>
    </div>
  );
}
