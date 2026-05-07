import { useState, useRef, useEffect, useCallback } from "react";
import { getCategoryIcon } from "@/lib/groups/group-category";
import { formatAmount } from "@/lib/format";
import { usePinGroup } from "@/hooks/use-pin-group";

export type GroupsListRowGroup = {
  id: string;
  name: string;
  category: string;
  memberCount: number;
  userBalance: number;
  currencyCode: string;
  pinnedAt: string | null;
};

export type GroupsListRowProps = {
  group: GroupsListRowGroup;
  selected: boolean;
  onSelect: (id: string) => void;
  onViewMembers?: (id: string) => void;
};

export function GroupsListRow({ group, selected, onSelect, onViewMembers }: GroupsListRowProps) {
  const icon = getCategoryIcon(group.category);
  const isPinned = !!group.pinnedAt;
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState({ x: 0, y: 0 });
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const pinGroup = usePinGroup();

  const openMenu = useCallback((x: number, y: number) => {
    setMenuPos({ x, y });
    setMenuOpen(true);
  }, []);

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    openMenu(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0]!;
    longPressTimer.current = setTimeout(() => {
      openMenu(touch.clientX, touch.clientY);
    }, 500);
  };

  const handleTouchEnd = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menuOpen]);

  const balancePill = () => {
    if (group.userBalance < 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-negative-muted border border-negative-border text-negative text-[11px] font-semibold">
          you owe {formatAmount(Math.abs(group.userBalance), group.currencyCode)}
        </span>
      );
    }
    if (group.userBalance > 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-positive-muted border border-positive-border text-positive text-[11px] font-semibold">
          you get {formatAmount(group.userBalance, group.currencyCode)}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-surface-raised border border-border text-fg-muted text-[11px]">
        settled
      </span>
    );
  };

  return (
    <>
      <button
        type="button"
        data-selected={selected}
        onClick={() => onSelect(group.id)}
        onContextMenu={handleContextMenu}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchMove={handleTouchEnd}
        aria-label={group.name}
        className={[
          "w-full text-left flex items-start gap-2.5 px-3.5 py-2.5",
          "transition-colors cursor-pointer",
          selected
            ? "bg-surface border-l-2 border-accent"
            : isPinned
              ? "border-l-2 border-yellow-400/70 hover:bg-surface/50"
              : "border-l-2 border-transparent hover:bg-surface/50",
        ].join(" ")}
      >
        <div
          className={[
            "size-8 rounded-lg flex items-center justify-center text-base shrink-0 mt-0.5",
            selected ? "bg-accent/10" : icon.bg,
          ].join(" ")}
        >
          {icon.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-0.5">
            {isPinned && <span className="text-yellow-400 text-[10px]">📌</span>}
            <span className="text-[13px] font-semibold truncate flex-1">{group.name}</span>
          </div>
          <span className="text-[10px] text-fg-muted">{group.memberCount} members</span>
        </div>
        <div className="shrink-0 self-center pl-2">{balancePill()}</div>
      </button>

      {menuOpen && (
        <div
          ref={menuRef}
          style={{ position: "fixed", top: menuPos.y, left: menuPos.x, zIndex: 100 }}
          className="bg-surface border border-border rounded-xl shadow-xl py-1 min-w-36 text-xs"
        >
          <button
            type="button"
            className="w-full text-left px-3 py-2 hover:bg-fg/5 flex items-center gap-2 cursor-pointer"
            onClick={() => {
              pinGroup.mutate(group.id);
              setMenuOpen(false);
            }}
          >
            {isPinned ? "📌 Unpin group" : "📌 Pin group"}
          </button>
          {onViewMembers && (
            <button
              type="button"
              className="w-full text-left px-3 py-2 hover:bg-fg/5 flex items-center gap-2 cursor-pointer"
              onClick={() => {
                onViewMembers(group.id);
                setMenuOpen(false);
              }}
            >
              👥 View members
            </button>
          )}
          <hr className="border-border my-1" />
          <button
            type="button"
            className="w-full text-left px-3 py-2 hover:bg-negative/10 text-negative flex items-center gap-2 cursor-pointer"
            onClick={() => setMenuOpen(false)}
          >
            🚪 Leave group
          </button>
        </div>
      )}
    </>
  );
}
