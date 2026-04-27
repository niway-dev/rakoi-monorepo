import { Card, CardContent } from "@rakoi/web-ui";

export function ExpensesMatrixSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-5 w-28 mb-2 bg-surface-muted rounded" />
      <Card>
        <CardContent className="min-h-[320px] p-4 space-y-3">
          <div className="h-4 w-2/3 bg-surface-muted rounded" />
          <div className="h-4 w-3/4 bg-surface-muted rounded" />
          <div className="h-4 w-1/2 bg-surface-muted rounded" />
          <div className="h-4 w-2/3 bg-surface-muted rounded" />
          <div className="h-4 w-3/5 bg-surface-muted rounded" />
        </CardContent>
      </Card>
    </div>
  );
}
