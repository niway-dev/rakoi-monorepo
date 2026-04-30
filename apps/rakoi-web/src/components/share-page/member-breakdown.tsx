import { Card, CardContent, Avatar, AvatarFallback } from "@rakoi/web-ui";
import { getMemberColor } from "@/lib/member-color";
import { formatAmount } from "@/lib/format";

interface ShareMember {
  member_id: string;
  display_name: string;
  is_offline: boolean;
  total_paid: number;
  total_owed: number;
  balance: number;
}

interface MemberBreakdownProps {
  members: ShareMember[];
  currency: string;
}

export function MemberBreakdown({ members, currency }: MemberBreakdownProps) {
  return (
    <section className="mb-6">
      <h2 className="font-display font-bold text-base text-fg mb-3">Member Breakdown</h2>
      <div className="space-y-2">
        {members.map((member) => {
          const color = getMemberColor(member.member_id);
          return (
            <Card key={member.member_id}>
              <CardContent className="p-4 flex items-center gap-3">
                <Avatar size="sm">
                  <AvatarFallback
                    className={`${color.tw.bg} ${color.tw.text} text-[10px] font-bold`}
                  >
                    {member.display_name.charAt(0).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-fg truncate">{member.display_name}</p>
                  <p className="text-[11px] text-fg-muted mt-0.5">
                    Paid {formatAmount(member.total_paid, currency)} · Owed{" "}
                    {formatAmount(member.total_owed, currency)}
                  </p>
                </div>
                <BalanceChip
                  balance={member.balance}
                  currency={currency}
                  memberId={member.member_id}
                />
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function BalanceChip({
  balance,
  currency,
  memberId,
}: {
  balance: number;
  currency: string;
  memberId: string;
}) {
  if (balance === 0) {
    return (
      <span
        data-testid={`balance-${memberId}`}
        className="text-xs text-fg-muted font-medium shrink-0"
      >
        Settled
      </span>
    );
  }
  if (balance > 0) {
    return (
      <span
        data-testid={`balance-${memberId}`}
        className="font-display font-bold text-sm text-positive shrink-0"
      >
        +{formatAmount(balance, currency)}
      </span>
    );
  }
  return (
    <span
      data-testid={`balance-${memberId}`}
      className="font-display font-bold text-sm text-negative shrink-0"
    >
      {formatAmount(balance, currency)}
    </span>
  );
}
