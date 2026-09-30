/**
 * Link-Ups are date-free enquiries. Older clients still send placeholder
 * booking dates, and existing editable templates may reference those fields.
 */
export function stripLinkUpDates(template: string): string {
  return template
    .replace(/\s*\([^)]*\{\{(?:startDate|endDate)\}\}[^)]*\)/gi, "")
    .replace(/\s*\[[^\]]*\{\{(?:startDate|endDate)\}\}[^\]]*\]/gi, "")
    .replace(
      /\s*(?:(?:from|between)\s+)?\{\{startDate\}\}\s*(?:to|through|until|and|→|->|–|—|-)\s*\{\{endDate\}\}/gi,
      "",
    )
    .replace(/\b(?:start|end)\s*date\s*[:=]?\s*\{\{(?:startDate|endDate)\}\}/gi, "")
    .replace(/\{\{(?:startDate|endDate)\}\}/gi, "")
    .replace(/\s*\(?\s*1970-01-01\s*(?:→|->|–|—|-|to)\s*1970-01-02\s*\)?/g, "")
    .replace(/\b(?:link[\s-]*up\s+)?dates?\s*[:=-]?\s*(?=[,.;!?]|$)/gi, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function dateOnly(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return typeof value === "string" ? value.slice(0, 10) : null;
}

export function isLinkUpPlaceholderDateRange(startDate: unknown, endDate: unknown): boolean {
  return dateOnly(startDate) === "1970-01-01" && dateOnly(endDate) === "1970-01-02";
}