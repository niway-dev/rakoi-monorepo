/** Public page of a group summary, served by the web app. */
export function shareUrl(origin: string, slug: string): string {
  return `${origin.replace(/\/$/, "")}/s/${slug}`;
}

export function buildSummaryMessage(groupName: string, url: string): string {
  return `Cuentas de ${groupName}: ${url}`;
}

/** Opens WhatsApp when installed and its web page when not. */
export function whatsappUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
