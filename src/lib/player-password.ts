export type PlayerPasswordError = "short" | "mismatch" | null;

/** Pure validation shared by the player password form and its tests. */
export function playerPasswordError(password: string, confirm: string): PlayerPasswordError {
  if (password.length < 8) return "short";
  if (password !== confirm) return "mismatch";
  return null;
}
