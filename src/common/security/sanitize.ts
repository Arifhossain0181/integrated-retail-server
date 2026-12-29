const stripControlCharacters = (value: string) =>
  value.replace(/[\u0000-\u001F\u007F]/g, "");

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
}

export function sanitizeText(value: string, maxLength = 500): string {
  return escapeHtml(stripControlCharacters(value).trim()).slice(0, maxLength);
}

export function sanitizeBody(value: unknown, depth = 0): unknown {
  if (depth > 5) return undefined;
  if (typeof value === "string") return sanitizeText(value);
  if (Array.isArray(value)) return value.slice(0, 100).map((item) => sanitizeBody(item, depth + 1));
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(key)) {
        result[key] = sanitizeBody(item, depth + 1);
      }
    }
    return result;
  }
  return value;
}
