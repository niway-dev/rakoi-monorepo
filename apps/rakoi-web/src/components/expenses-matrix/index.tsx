import type { ExpenseRow } from "@/server-functions/get-group-balances";
import type { GroupMember } from "@rakoi/application/groups";
import { useViewport } from "@/hooks/use-viewport";
import { useExpensesMatrix } from "./use-expenses-matrix";
import { ExpensesMatrixDesktop } from "./desktop";
import { ExpensesMatrixMobile } from "./mobile";
import { ExpensesMatrixSkeleton } from "./parts/skeleton";

export interface ExpensesMatrixProps {
  groupId: string;
  expenses: ExpenseRow[];
  members: GroupMember[];
  currentMemberId: string;
  currencyCode: string;
}

export function ExpensesMatrix(props: ExpensesMatrixProps) {
  const matrix = useExpensesMatrix({
    expenses: props.expenses,
    members: props.members,
    currentMemberId: props.currentMemberId,
  });
  const viewport = useViewport();

  if (viewport === null) return <ExpensesMatrixSkeleton />;
  if (viewport === "mobile") return <ExpensesMatrixMobile {...props} matrix={matrix} />;
  return <ExpensesMatrixDesktop {...props} matrix={matrix} />;
}
