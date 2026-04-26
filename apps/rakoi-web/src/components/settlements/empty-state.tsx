// apps/rakoi-web/src/components/settlements/empty-state.tsx
import { Card, CardContent } from "@rakoi/web-ui";

export function EmptyState({ message }: { message?: string }) {
  return (
    <Card>
      <CardContent className="p-8 text-center">
        <p className="text-fg-secondary text-sm">{message ?? "All settled! 🎉"}</p>
      </CardContent>
    </Card>
  );
}
