import type { IEmailProvider, EmailMessage } from "./email-provider.interface";

export class ResendEmailProvider implements IEmailProvider {
  constructor(private apiKey: string) {}

  async send(message: EmailMessage): Promise<void> {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: message.from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    });

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const msg = (body as { message?: string }).message ?? "Unknown error";
      throw new Error(`Resend error ${res.status}: ${msg}`);
    }
  }
}
