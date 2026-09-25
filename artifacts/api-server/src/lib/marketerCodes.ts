export function getNextMarketerCode(existingCodes: string[]): string {
  const highestNumber = existingCodes.reduce((highest, code) => {
    const match = /^MKT-(\d+)$/i.exec(code);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);

  return `MKT-${(highestNumber + 1).toString().padStart(5, "0")}`;
}

export function isUniqueConstraintViolation(error: unknown): boolean {
  const visited = new Set<object>();
  let current: unknown = error;
  while (current && typeof current === "object" && !visited.has(current)) {
    visited.add(current);
    const databaseError = current as { code?: unknown; errno?: unknown; cause?: unknown };
    if (
      databaseError.code === "23505" ||
      databaseError.code === "ER_DUP_ENTRY" ||
      databaseError.errno === 1062
    ) {
      return true;
    }
    current = databaseError.cause;
  }
  return false;
}