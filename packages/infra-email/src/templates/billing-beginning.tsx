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
import { fmt, formatBillTotals } from "./utils";
import type { BillItem, BillTotal } from "./utils";

export interface BillingBeginningData {
  userName: string;
  month: string;
  bills: BillItem[];
  totals: BillTotal[];
  appUrl: string;
}

export function BillingBeginningEmail({
  userName,
  month,
  bills,
  totals,
  appUrl,
}: BillingBeginningData) {
  const totalsFormatted = formatBillTotals(totals);
  return (
    <Html>
      <Head />
      <Preview>
        Your bills for {month} — {totalsFormatted}
      </Preview>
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
            Your bills for {month}
          </Text>
          <Text style={{ fontSize: "16px", color: "#666", lineHeight: "24px" }}>
            Hi {userName}, here are your bills for {month}:
          </Text>
          {bills.map((b, i) => (
            <Section key={i} style={{ padding: "8px 0", borderBottom: "1px solid #e6e6e6" }}>
              <Text style={{ margin: 0, fontSize: "14px" }}>
                {b.name} — Day {b.dueDay} — {b.currency} {fmt(b.amount, b.currency)}
              </Text>
            </Section>
          ))}
          {totals.map((total) => (
            <Text
              key={total.currency}
              style={{ fontSize: "16px", fontWeight: "bold", marginTop: "16px" }}
            >
              Total: {total.currency} {fmt(total.amount, total.currency)}
            </Text>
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
