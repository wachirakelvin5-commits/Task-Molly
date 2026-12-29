// The part of an address a map can't give: the apartment (or building) name and the house number.
// A request needs both, so the form collects them in two boxes and keeps them as one line
// ("Greenwood Court, House 12"), the same as before for the private contact record.

export interface UnitParts {
  apartment: string;
  house: string;
}

/** One line from the two boxes, or '' until both are filled (so the form refuses to post). */
export function joinUnit({ apartment, house }: UnitParts): string {
  const a = apartment.trim();
  const h = house.trim();
  if (!a || !h) return '';
  const number = /^[a-z]?\d+[a-z]?$/i.test(h) ? `House ${h}` : h;
  return `${a}, ${number}`.slice(0, 100);
}

/** The two boxes from a saved line. A line from before the split goes into the apartment box. */
export function splitUnit(unit: string): UnitParts {
  const text = unit.trim();
  const cut = text.lastIndexOf(', ');
  if (cut <= 0) return { apartment: text, house: '' };
  return { apartment: text.slice(0, cut), house: text.slice(cut + 2).replace(/^House\s+(?=[a-z]?\d)/i, '') };
}
