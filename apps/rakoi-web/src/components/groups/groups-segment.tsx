import type { ReactNode } from "react";

export type GroupsSegmentAccent = "negative" | "positive" | "muted";

export type GroupsSegmentProps = {
  title: string;
  count: number;
  accent: GroupsSegmentAccent;
  muted?: boolean;
  children: ReactNode;
};

const ACCENT_CLASSES: Record<GroupsSegmentAccent, { dot: string; text: string }> = {
  negative: { dot: "bg-negative", text: "text-negative" },
  positive: { dot: "bg-positive", text: "text-positive" },
  muted: { dot: "bg-fg-muted", text: "text-fg-muted" },
};

export function GroupsSegment({ title, count, accent, muted, children }: GroupsSegmentProps) {
  const cls = ACCENT_CLASSES[accent];
  return (
    <section className={muted ? "mb-2 opacity-70" : "mb-2"}>
      <header className="px-4 pt-2.5 pb-1.5 flex items-center gap-2">
        <span className={`size-1.5 rounded-full ${cls.dot}`} aria-hidden />
        <span className={`text-[10px] font-bold font-mono tracking-wider uppercase ${cls.text}`}>
          {title}
        </span>
        <span className="text-[10px] text-fg-muted font-mono">{count}</span>
      </header>
      <div>{children}</div>
    </section>
  );
}
