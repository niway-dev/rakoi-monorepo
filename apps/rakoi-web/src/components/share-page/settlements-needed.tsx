import { ArrowRight } from "lucide-react";
import { Card, CardContent } from "@rakoi/web-ui";
import { formatAmount } from "@/lib/format";

interface ShareSettlement {
  from_member_id: string;
  from_name: string;
  to_member_id: string;
  to_name: string;
  amount: number;
}

interface SettlementsNeededProps {
  settlements: ShareSettlement[];
  currency: string;
}

export function SettlementsNeeded({ settlements, currency }: SettlementsNeededProps) {
  return (
    <section className="mb-6">
      <h2 className="font-display font-bold text-base text-fg mb-3">Settlements Needed</h2>
      {settlements.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-center">
            <p className="text-fg-secondary text-xs">All settled!</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <div className="divide-y divide-border-subtle">
            {settlements.map((s, i) => (
              <div key={`s-${i}`} className="flex items-center gap-2 px-4 py-2.5">
                <span className="size-6 rounded bg-negative-muted border border-negative-border flex items-center justify-center text-negative text-[10px] font-bold shrink-0">
                  {s.from_name.charAt(0).toUpperCase()}
                </span>
                <span className="text-xs font-medium text-fg">{s.from_name}</span>
                <ArrowRight className="size-3 text-accent shrink-0" />
                <span className="size-6 rounded bg-positive-muted border border-positive-border flex items-center justify-center text-positive text-[10px] font-bold shrink-0">
                  {s.to_name.charAt(0).toUpperCase()}
                </span>
                <span className="text-xs font-medium text-fg">{s.to_name}</span>
                <span className="ml-auto font-display font-bold text-sm text-gold-400 shrink-0">
                  {formatAmount(s.amount, currency)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}
    </section>
  );
}
