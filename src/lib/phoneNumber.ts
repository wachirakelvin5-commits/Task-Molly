/**
 * Tidies a typed phone number. Kenyan mobiles (07…, 01…, 7…, 254…, +254…) become "0712 345 678";
 * numbers from other countries need their "+" and code. Null when it isn't a complete number.
 */
export function tidyPhone(input: string | null | undefined): string | null {
  const text = (input || '').trim();
  if (/[^\d\s()+.-]/.test(text)) return null;
  const digits = text.replace(/\D/g, '');
  const local = digits.replace(/^254/, '').replace(/^0/, '');
  const kenyan = /^254/.test(digits) || !text.startsWith('+');
  if (kenyan) return /^[17]\d{8}$/.test(local) ? `0${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}` : null;
  return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
}

export const PHONE_HELP = 'Please enter a 10-digit phone number, or one starting with +254';
