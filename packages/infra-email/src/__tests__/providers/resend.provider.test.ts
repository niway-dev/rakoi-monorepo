import { describe, it, expect, vi, beforeEach } from "vitest";
import { ResendEmailProvider } from "../../providers/resend.provider";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const provider = new ResendEmailProvider("test-api-key");

const message = {
  to: "user@example.com",
  from: "notification@rakoi.app",
  subject: "Test Subject",
  html: "<p>Hello</p>",
  text: "Hello",
};

describe("ResendEmailProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("calls Resend API with correct endpoint and headers", async () => {
    mockFetch.mockResolvedValue(new Response("{}", { status: 200 }));

    await provider.send(message);

    expect(mockFetch).toHaveBeenCalledWith("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer test-api-key",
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
  });

  it("throws on non-2xx response with error message from body", async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ message: "Invalid API key" }), { status: 401 }),
    );

    await expect(provider.send(message)).rejects.toThrow("Resend error 401: Invalid API key");
  });

  it("throws on non-2xx response when body has no message field", async () => {
    mockFetch.mockResolvedValue(new Response("{}", { status: 500 }));

    await expect(provider.send(message)).rejects.toThrow("Resend error 500: Unknown error");
  });
});
