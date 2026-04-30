import { Users } from "lucide-react";

export function GroupsPreviewEmptyState() {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center px-8 py-16">
      <div className="size-12 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center mb-4">
        <Users className="size-5 text-accent" />
      </div>
      <h2 className="font-bold text-base text-fg mb-1">Select a group to see balance</h2>
      <p className="text-fg-muted text-xs max-w-xs">
        Pick any group from the list on the left to preview its balance, members, and recent
        activity.
      </p>
    </div>
  );
}
