import { AlertIcon, CheckIcon, ClockIcon, UsersIcon } from "./Icons";

type Kind = "in" | "missing" | "late" | "manual" | "self";

const MAP: Record<Kind, { label: string; cls: string; Icon: typeof CheckIcon }> = {
  in: { label: "Đã vào", cls: "bg-ok-soft text-ok", Icon: CheckIcon },
  missing: { label: "Chưa vào", cls: "bg-paper text-muted", Icon: ClockIcon },
  late: { label: "Trễ", cls: "bg-warn-soft text-warn", Icon: AlertIcon },
  manual: { label: "Lễ tân check-in", cls: "bg-hall-soft text-hall", Icon: CheckIcon },
  self: { label: "Tự đăng ký", cls: "bg-warn-soft text-warn", Icon: UsersIcon },
};

export function StatusBadge({ kind }: { kind: Kind }) {
  const { label, cls, Icon } = MAP[kind];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[15px] font-medium ${cls}`}>
      <Icon className="w-3.5 h-3.5" />
      {label}
    </span>
  );
}
