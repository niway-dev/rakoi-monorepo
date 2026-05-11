import { describe, it, expect, vi, beforeEach } from "vitest";

const mockSend = vi.fn();

vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(() => ({
    emails: { send: mockSend },
  })),
}));

import { ResendEmailProvider } from "../../providers/resend.provider";

const message = {
  to: "user@example.com",
  from: "notification@rakoi.app",
  subject: "Test Subject",
  html: "<p>Hello</p>",
  text: "Hello",
};

describe("ResendEmailProvider", () => {
  let provider: ResendEmailProvider;

  beforeEach(() => {
    vi.clearAllMocks();
    provider = new ResendEmailProvider("test-api-key");
  });

  it("calls Resend SDK send with correct fields", async () => {
    mockSend.mockResolvedValue({ data: { id: "email_id" }, error: null });

    await provider.send(message);

    expect(mockSend).toHaveBeenCalledWith({
      from: message.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
  });

  it("throws when Resend SDK returns an error", async () => {
    mockSend.mockResolvedValue({ data: null, error: { message: "Invalid API key" } });

    await expect(provider.send(message)).rejects.toThrow("Resend error: Invalid API key");
  });
});
