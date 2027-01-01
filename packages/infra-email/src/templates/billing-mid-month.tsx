import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { fmt } from "./utils";
import type { BillItem } from "./utils";

export interface BillingMidMonthData {
  userName: string;
  month: string;
  pendingBills: BillItem[];
  paidCount: number;
  appUrl: string;
}

export function BillingMidMonthEmail({
  userName,
  month,
  pendingBills,
  paidCount,
  appUrl,
}: BillingMidMonthData) {
  const pendingCount = pendingBills.length;
  return (
    <Html>
      <Head />
      <Preview>{`${pendingCount} bill(s) still pending in ${month}`}</Preview>
      <Body style={{ backgroundColor: "#f6f9fc", fontFamily: "sans-serif" }}>
        <Container
          style={{
            backgroundColor: "#ffffff",
            padding: "40px",
            borderRadius: "8px",
            margin: "40px auto",
            maxWidth: "480px",
          }}
        >
          <Text style={{ fontSize: "24px", fontWeight: "bold", color: "#1a1a1a" }}>
            Mid-month reminder
          </Text>
          <Text style={{ fontSize: "16px", color: "#666", lineHeight: "24px" }}>
            Hi {userName}, you have <strong>{pendingCount} bill(s)</strong> still pending in {month}
            .
          </Text>
          {paidCount > 0 && (
            <Text style={{ fontSize: "14px", color: "#666" }}>
              You&apos;ve already paid {paidCount} bill(s) — great job!
            </Text>
          )}
          {pendingBills.map((b, i) => (
            <Section key={i} style={{ padding: "8px 0", borderBottom: "1px solid #e6e6e6" }}>
              <Text style={{ margin: 0, fontSize: "14px" }}>
                {b.name} — Day {b.dueDay} — {b.currency} {fmt(b.amount, b.currency)}
              </Text>
            </Section>
          ))}
          <Section style={{ textAlign: "center" as const, margin: "32px 0" }}>
            <Button
              href={`${appUrl}/wallet`}
              style={{
                backgroundColor: "#000",
                color: "#fff",
                padding: "12px 24px",
                borderRadius: "6px",
                fontSize: "16px",
                textDecoration: "none",
              }}
            >
              View in Rakoi
            </Button>
          </Section>
          <Hr style={{ borderColor: "#e6e6e6" }} />
        </Container>
      </Body>
    </Html>
  );
}
