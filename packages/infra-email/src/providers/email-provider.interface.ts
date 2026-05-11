export interface EmailMessage {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
}

export interface IEmailProvider {
  send(message: EmailMessage): Promise<void>;
}
