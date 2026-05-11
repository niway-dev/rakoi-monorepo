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

export interface InvitationEmailData {
  condominiumName: string;
  invitedByName: string;
  role: string;
  inviteUrl: string;
  code: string;
}

export function InvitationEmail({
  condominiumName,
  invitedByName,
  role,
  inviteUrl,
  code,
}: InvitationEmailData) {
  return (
    <Html>
      <Head />
      <Preview>Has sido invitado a {condominiumName}</Preview>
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
          <Text
            style={{
              fontSize: "24px",
              fontWeight: "bold",
              color: "#1a1a1a",
              marginBottom: "8px",
            }}
          >
            Invitacion a {condominiumName}
          </Text>
          <Text style={{ fontSize: "16px", color: "#666", lineHeight: "24px" }}>
            {invitedByName} te ha invitado como <strong>{role}</strong> al condominio{" "}
            {condominiumName}.
          </Text>
          <Text
            style={{
              fontSize: "14px",
              color: "#666",
              lineHeight: "22px",
              marginTop: "24px",
              marginBottom: "8px",
            }}
          >
            Tu codigo de invitacion:
          </Text>
          <Section style={{ textAlign: "center" as const, margin: "0 0 24px 0" }}>
            {code.split("").map((digit, i) => (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  width: "40px",
                  height: "48px",
                  lineHeight: "48px",
                  textAlign: "center" as const,
                  fontSize: "24px",
                  fontWeight: 700,
                  color: "#1a1a1a",
                  backgroundColor: "#f4f4f5",
                  borderRadius: "8px",
                  margin: "0 3px",
                }}
              >
                {digit}
              </span>
            ))}
          </Section>
          <Text
            style={{
              fontSize: "13px",
              color: "#999",
              textAlign: "center" as const,
              margin: "0 0 32px 0",
            }}
          >
            Ingresa este codigo en la app para aceptar tu invitacion.
          </Text>
          <Section style={{ textAlign: "center" as const, margin: "0 0 32px 0" }}>
            <Button
              href={inviteUrl}
              style={{
                backgroundColor: "#000",
                color: "#fff",
                padding: "12px 24px",
                borderRadius: "6px",
                fontSize: "16px",
                textDecoration: "none",
              }}
            >
              Aceptar Invitacion
            </Button>
          </Section>
          <Hr style={{ borderColor: "#e6e6e6" }} />
          <Text style={{ fontSize: "12px", color: "#999" }}>
            Si no esperabas esta invitacion, puedes ignorar este correo.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}
