/** Safely reads a mysql2 error code without assuming every thrown value is an Error. */
export function hasMysqlErrorCode(error: unknown, code: string): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && error.code === code);
}
