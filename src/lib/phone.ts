/** Telesom mobile numbers: +2526 3 followed by 7 digits (configurable later). */
export const TELESOM_PHONE = /^\+2526[3]\d{7}$/;

/** "+252634000123" → "+252 63 ••• 0123". */
export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 8) return "•••";
  return `+${digits.slice(0, 3)} ${digits.slice(3, 5)} ••• ${digits.slice(-4)}`;
}

/** Turns "063 4 000 123", "634000123" or "+252634000123" into "+252634000123". */
export function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, "");
  if (digits.startsWith("252")) return `+${digits}`;
  if (digits.startsWith("0")) return `+252${digits.slice(1)}`;
  return `+252${digits}`;
}
