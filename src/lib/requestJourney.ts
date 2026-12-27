// Turns the journey's extra steps (tailored choices, premium duration) into request fields.
import { journeyFor } from '../data/serviceJourneys';

/** Choices made in "Make it yours": group id -> picked options. */
export type Preferences = Record<string, string[]>;

/** Premium plan lengths, in months. */
export const PREMIUM_MONTHS = [1, 3, 6, 12] as const;
export type PremiumMonths = (typeof PREMIUM_MONTHS)[number];

/** Tap an option: 'one' groups swap the choice (tap again to clear); 'many' groups toggle it. */
export function togglePreference(prefs: Preferences, groupId: string, option: string, pick: 'one' | 'many'): Preferences {
  const current = prefs[groupId] || [];
  let next: string[];
  if (pick === 'one') next = current[0] === option ? [] : [option];
  else next = current.includes(option) ? current.filter((o) => o !== option) : [...current, option];
  const out = { ...prefs };
  if (next.length) out[groupId] = next;
  else delete out[groupId];
  return out;
}

/** Only the groups and options the service actually offers, in its order (and at most 12 groups). */
export function cleanPreferences(serviceId: string, prefs: Preferences): Preferences {
  const journey = journeyFor(serviceId);
  if (!journey) return {};
  const out: Preferences = {};
  for (const g of journey.groups) {
    const picked = g.options.filter((o) => (prefs[g.id] || []).includes(o));
    if (picked.length) out[g.id] = g.pick === 'one' ? picked.slice(0, 1) : picked;
  }
  return out;
}

/** Readable lines for the description, e.g. "Protein: Chicken, Fish". */
export function preferenceLines(serviceId: string, prefs: Preferences): string[] {
  const journey = journeyFor(serviceId);
  if (!journey) return [];
  const clean = cleanPreferences(serviceId, prefs);
  return journey.groups.filter((g) => clean[g.id]).map((g) => `${g.label}: ${clean[g.id].join(', ')}`);
}

export function premiumLabel(months: PremiumMonths): string {
  if (months === 12) return '1 year';
  return months === 1 ? '1 month' : `${months} months`;
}

/**
 * The description providers read: premium plan first, then the person's own words, then their
 * choices. Kept within the 2,000 characters the rules allow.
 */
export function composeDescription(opts: {
  serviceId: string;
  description: string;
  preferences?: Preferences;
  notes?: string;
  premiumMonths?: PremiumMonths | null;
  startLabel?: string;
}): string {
  const parts: string[] = [];
  if (opts.premiumMonths) {
    parts.push(`Premium plan: ${premiumLabel(opts.premiumMonths)}${opts.startLabel ? `, starting ${opts.startLabel}` : ''}`);
  }
  if (opts.description.trim()) parts.push(opts.description.trim());
  const lines = preferenceLines(opts.serviceId, opts.preferences || {});
  if (lines.length) parts.push(['Your choices:', ...lines.map((l) => `\u2022 ${l}`)].join('\n'));
  if (opts.notes?.trim()) parts.push(`Notes: ${opts.notes.trim()}`);
  return parts.join('\n\n').slice(0, 2000);
}

/** Extra request fields for the journey (added to buildRequestPayload's result). */
export function journeyFields(serviceId: string, prefs: Preferences, premiumMonths: PremiumMonths | null) {
  const clean = cleanPreferences(serviceId, prefs);
  return {
    ...(Object.keys(clean).length ? { preferences: clean } : {}),
    ...(premiumMonths ? { requestKind: 'premium', durationMonths: premiumMonths, urgency: `Premium (${premiumLabel(premiumMonths)})` } : {}),
  };
}
