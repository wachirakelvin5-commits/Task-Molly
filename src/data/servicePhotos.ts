// The photo behind a provider's Home for each service (ids from serviceCatalog.ts).
// Free Unsplash photos, loaded from Unsplash like the landing page's.

// [photo, where its subject is in % from the left and from the top], so Home can keep it in view.
const SERVICE_PHOTOS: Record<string, [string, number, number]> = {
  errand_runner: ['1656608518419-5a90405aa5cd', 52, 55],
  shopping: ['1760565030786-91526dff426c', 50, 45],
  grocery_shopping: ['1584473457406-6240486418e9', 55, 55],
  mama_fua: ['1622473590925-e3616c0a41bf', 80, 42],
  carpet_sofa_cleaning: ['1758523670739-0d26a3ee976d', 33, 38],
  laundry_ironing: ['1714321960831-c8753b534400', 45, 38],
  indoor_cleaning: ['1581578731548-c64695cc6952', 42, 32],
  cook_meal: ['1577106263724-2c8e03bfe9cf', 58, 50],
  plumbing_repairs: ['1676210134188-4c05dd172f89', 28, 50],
  electrical_solar: ['1621905251189-08b45d6a269e', 30, 32],
  fundi_handyman: ['1504148455328-c376907d081c', 52, 40],
  carpenter: ['1659930087003-2d64e33181f7', 50, 45],
  appliance_repair: ['1778731660248-044f78e8c1fb', 45, 62],
  tv_mounting: ['1586024486164-ce9b3d87e09f', 38, 30],
  movers_relocation: ['1694715669993-ea0022b470f7', 68, 50],
  pest_control: ['1670989292166-8b20b9530438', 32, 35],
  gardening_landscaping: ['1617576683096-00fc8eecb3af', 40, 42],
  security_cctv: ['1549109926-58f039549485', 55, 48],
  house_painting: ['1693985120993-e9b203ce7631', 52, 22],
  airbnb_cleaning: ['1731336478850-6bce7235e320', 68, 52],
  dog_walking: ['1530700131180-d43d9b8cc41f', 52, 36],
  elder_care: ['1586324304780-c9a5031a3599', 52, 52],
  moms_helper: ['1575364289437-fb1479d52732', 62, 58],
  driver: ['1636012474705-b91610743811', 58, 42],
  gas: ['1728509741559-44172bcd86b3', 50, 38],
  internet_installation: ['1733810763720-4c83af0668ea', 50, 38],
  makeup_professional: ['1516975080664-ed2fc6a32937', 45, 42],
  tailoring_alterations: ['1649182369902-adc2d56cd6c9', 55, 58],
  // Retired services some providers still have.
  outdoor_services: ['1617576683096-00fc8eecb3af', 40, 42],
  office_cleaning: ['1628177142898-93e36e4e3a50', 65, 48],
  moving_cleaning: ['1628177142898-93e36e4e3a50', 65, 48],
  express_cleaning: ['1628177142898-93e36e4e3a50', 65, 48],
  extra_care: ['1586324304780-c9a5031a3599', 52, 52],
  car_wash: ['1607860108855-64acf2078ed9', 40, 45],
};

/** Stands in for a category the provider was given without a matching approved service. */
const CATEGORY_SERVICE: Record<string, string> = {
  'Cleaning & Domestic': 'indoor_cleaning',
  'Plumbing & Water': 'plumbing_repairs',
  'Electrical & Solar': 'electrical_solar',
  'Repairs & Fundi': 'fundi_handyman',
  'Outdoor & Relocation': 'movers_relocation',
  'Tailoring & Alterations': 'tailoring_alterations',
};

/** Shown until a provider has an approved service. */
const DEFAULT_SERVICE = 'electrical_solar';

/**
 * The photos for a provider's approved services, in order and without repeats. One service gives one
 * still photo; more than one gives a set that HeroVideo fades through. Always has at least one.
 * `categoryOf` says which category a service belongs to (categoryForService).
 */
export function scenesForServices(
  serviceIds: string[],
  categories: string[],
  categoryOf: (serviceId: string) => string | undefined,
) {
  const covered = new Set(serviceIds.map(categoryOf));
  const standIns = categories.filter((category) => !covered.has(category)).map((category) => CATEGORY_SERVICE[category]);
  // Keyed by photo, because some services share one.
  const photos = new Map([...serviceIds, ...standIns].map((id) => SERVICE_PHOTOS[id]).filter(Boolean).map((entry) => [entry[0], entry]));

  return (photos.size > 0 ? [...photos.values()] : [SERVICE_PHOTOS[DEFAULT_SERVICE]]).map(([photo, x, y]) => ({
    id: photo,
    url: `https://images.unsplash.com/photo-${photo}?q=80&w=1600&auto=format&fit=crop`,
    alt: '',
    focus: { x, y },
  }));
}

export const hasPhoto = (serviceId: string) => serviceId in SERVICE_PHOTOS;
