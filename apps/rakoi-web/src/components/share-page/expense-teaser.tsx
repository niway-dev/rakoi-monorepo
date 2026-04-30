import { Link } from "@tanstack/react-router";
import { Lock, LogIn, UserPlus } from "lucide-react";
import { Button, Avatar, AvatarFallback, Card } from "@rakoi/web-ui";
import { getMemberColor } from "@/lib/member-color";
import { fakeAmount } from "@/lib/fake-amount";
import { formatAmount } from "@/lib/format";

interface TeaserMember {
  member_id: string;
  display_name: string;
}

interface ExpenseBreakdownTeaserProps {
  members: TeaserMember[];
  currency: string;
  redirectPath: string;
}

const FAKE_ROW_COUNT = 5;
const FAKE_LABELS = ["Cena grupal", "Transporte", "Alojamiento", "Bebidas", "Snacks"];

function isCellBlank(memberId: string, row: number): boolean {
  let h = 5381;
  const s = memberId + "blank" + row;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return Math.abs(h) % 10 < 3;
}

function isPayerCell(memberId: string, row: number, members: TeaserMember[]): boolean {
  let h = 5381;
  const s = "payer" + row;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  const payerIndex = Math.abs(h) % members.length;
  return members[payerIndex]?.member_id === memberId;
}

export function ExpenseBreakdownTeaser({
  members,
  currency,
  redirectPath,
}: ExpenseBreakdownTeaserProps) {
  const gridCols = `minmax(140px, 1fr) repeat(${members.length}, minmax(64px, 1fr)) minmax(70px, auto)`;

  return (
    <section className="mb-6">
      <h2 className="font-display font-bold text-base text-fg mb-3 flex items-center gap-2">
        Expense Breakdown
        <Lock className="size-3.5 text-fg-muted" />
      </h2>

      <Card className="relative overflow-hidden">
        {/* Fake grid (blurred by overlay) */}
        <div className="overflow-auto" aria-hidden="true">
          <div className="grid text-xs" style={{ gridTemplateColumns: gridCols }}>
            {/* Header row */}
            <div className="px-3 py-2 border-r border-b border-border-subtle font-mono uppercase tracking-wider text-fg-muted text-[10px]">
              Expense ↓ / Person →
            </div>
            {members.map((m) => {
              const color = getMemberColor(m.member_id);
              return (
                <div
                  key={m.member_id}
                  className="flex flex-col items-center justify-center gap-1 py-2 border-b border-l border-border-subtle"
                >
                  <Avatar size="sm">
                    <AvatarFallback
                      className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}
                    >
                      {m.display_name.charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className={`text-[10px] font-semibold ${color.tw.text}`}>
                    {m.display_name.charAt(0).toUpperCase()}
                  </span>
                </div>
              );
            })}
            <div className="px-2 py-2 border-b border-l border-border-subtle font-mono text-[10px] text-gold-400 text-right uppercase tracking-wide">
              Total
            </div>

            {/* Fake expense rows */}
            {Array.from({ length: FAKE_ROW_COUNT }, (_, row) => (
              <FakeExpenseRow
                key={row}
                row={row}
                label={FAKE_LABELS[row] ?? `Expense ${row + 1}`}
                members={members}
                currency={currency}
              />
            ))}
          </div>
        </div>

        {/* Lock overlay */}
        <div className="absolute inset-0 backdrop-blur-sm bg-surface/80 flex flex-col items-center justify-center gap-4 p-6 text-center">
          <Lock className="size-6 text-fg-muted" />
          <div>
            <p className="font-display font-bold text-sm text-fg mb-1">
              See the full expense breakdown
            </p>
            <p className="text-xs text-fg-secondary leading-relaxed max-w-xs">
              Sign up to see every expense, who paid what, and how amounts were split.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 w-full max-w-xs">
            <Link to="/auth/signup" search={{ redirect: redirectPath }} className="flex-1">
              <Button className="w-full" size="sm">
                <UserPlus className="size-3.5" />
                Sign up free
              </Button>
            </Link>
            <Link to="/auth/login" search={{ redirect: redirectPath }} className="flex-1">
              <Button variant="outline" className="w-full" size="sm">
                <LogIn className="size-3.5" />
                Log in
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    </section>
  );
}

function FakeExpenseRow({
  row,
  label,
  members,
  currency,
}: {
  row: number;
  label: string;
  members: TeaserMember[];
  currency: string;
}) {
  let rowTotal = 0;
  const cells = members.map((m) => {
    const blank = isCellBlank(m.member_id, row);
    const payer = isPayerCell(m.member_id, row, members);
    const amount = blank ? 0 : fakeAmount(m.member_id, row);
    if (!blank) rowTotal += amount;
    return { memberId: m.member_id, blank, payer, amount };
  });

  return (
    <>
      <div
        data-testid="fake-expense-row"
        className="px-3 py-2.5 border-r border-b border-border-subtle text-fg-secondary truncate"
      >
        {label}
      </div>
      {cells.map((cell) => {
        const color = getMemberColor(cell.memberId);
        return (
          <div
            key={cell.memberId}
            className={`px-2 py-2.5 border-l border-b border-border-subtle text-right font-mono text-[11px] ${
              cell.blank
                ? "text-fg-muted"
                : cell.payer
                  ? `${color.tw.bg} ${color.tw.text} font-bold`
                  : "text-fg-secondary"
            }`}
          >
            {cell.blank ? "n/a" : formatAmount(cell.amount, currency)}
          </div>
        );
      })}
      <div className="px-2 py-2.5 border-l border-b border-border-subtle text-right font-mono text-[11px] text-gold-400">
        {formatAmount(rowTotal, currency)}
      </div>
    </>
  );
}
