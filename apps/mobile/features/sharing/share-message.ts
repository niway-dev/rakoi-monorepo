import type { Catalog } from "@/i18n";

/** Public page of a group summary, served by the web app. */
export function shareUrl(origin: string, slug: string): string {
  return `${origin.replace(/\/$/, "")}/s/${slug}`;
}

export function buildSummaryMessage(groupName: string, url: string, t: Catalog): string {
  return t.summary.message(groupName, url);
}

/** Opens WhatsApp when installed and its web page when not. */
export function whatsappUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
