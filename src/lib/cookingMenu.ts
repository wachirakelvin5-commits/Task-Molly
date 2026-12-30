// What a cook needs to see first on a "Cook & Meal Preparation" request: the favourite dishes the
// client picked in the request form, and what they typed beside them. The form saves these inside
// the description, after the client's own words (composeDescription in requestJourney.ts).
import { findService } from '../data/serviceCatalog';
import { splitDescription } from './editRequest';
import { preferenceLines } from './requestJourney';

export interface CookingMenu {
  /** e.g. { label: 'Protein', value: 'Chicken, Fish' }: dietary needs first, then the form's order. */
  dishes: { label: string; value: string }[];
  /** The rest of the description: any premium plan line and the client's own words. */
  words: string;
}

/** Null when it isn't a cooking request, or the client gave no dishes or notes. */
export function cookingMenu(request: Record<string, any>): CookingMenu | null {
  const service = findService(request.serviceId) || findService(request.serviceType);
  if (service?.id !== 'cook_meal') return null;

  const { description, notes } = splitDescription(request, 'cook_meal');
  const dishes = preferenceLines('cook_meal', request.preferences || {}).map((line) => {
    const colon = line.indexOf(': ');
    return { label: line.slice(0, colon), value: line.slice(colon + 2) };
  });
  // Allergies and other needs go on top, so a long list never pushes them out of sight.
  const diet = dishes.findIndex((d) => d.label === 'Dietary needs');
  if (diet > 0) dishes.unshift(...dishes.splice(diet, 1));
  if (notes) dishes.push({ label: 'Notes', value: notes });
  if (!dishes.length) return null;

  const premium = request.durationMonths ? String(request.description || '').match(/^\s*(Premium plan: [^\n]*)/)?.[1] : '';
  return { dishes, words: [premium, description].filter(Boolean).join('\n\n') };
}
