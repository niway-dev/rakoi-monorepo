import { Card, CardContent } from "@rakoi/web-ui";
import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";

interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

export function ExpensesMatrix({ expenses }: ExpensesMatrixProps) {
  return (
    <div>
      <h2 className="font-display font-bold text-base text-fg mb-2">
        Expenses
        {expenses.length > 0 && (
          <span className="text-fg-muted font-normal text-xs ml-1.5">({expenses.length})</span>
        )}
      </h2>
      {expenses.length === 0 && (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-fg-secondary text-xs">No expenses yet. Add your first one!</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
