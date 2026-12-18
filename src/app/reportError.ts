/**
 * The one place unexpected errors go. The UI always shows its own plain-language message;
 * this keeps the technical detail for debugging (inside Oki it would forward to crash reporting).
 */
export function reportError(where: string, error: unknown): void {
  console.error(`[lip-check] ${where}`, error);
}
