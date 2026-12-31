/**
 * The provider agreements shown on the Categories page (ProviderMyServices). Providers accept
 * them with the Terms of Service when they sign up or sign in, so there is nothing to sign here:
 * the page only lets them download a copy to read. The PDFs live in public/agreements/.
 * When an agreement changes, replace its PDF and update `version`.
 */
export interface ProviderAgreement {
  id: string;
  title: string;
  summary: string;
  file: string;
  version: string;
}

export const PROVIDER_AGREEMENTS: ProviderAgreement[] = [
  {
    id: 'standards-of-practice',
    title: 'Standards of Practice',
    summary: 'Brand standards, uniform, code of conduct and the standards for each service.',
    file: 'agreements/task-molly-standards-of-practice.pdf',
    version: 'v1.1 · 31 Dec 2026',
  },
  {
    id: 'service-charge-and-fees',
    title: 'Service Charge & Fees',
    summary: 'The 50 KES platform fee, how to pay it, getting paid and verification.',
    file: 'agreements/task-molly-service-charge-and-fees.pdf',
    version: 'v1.1 · 31 Dec 2026',
  },
  {
    id: 'data-privacy-and-protection',
    title: 'Data Privacy & Protection',
    summary: 'What we collect about you, and how you must protect client information.',
    file: 'agreements/task-molly-data-privacy-and-protection.pdf',
    version: 'v1.1 · 31 Dec 2026',
  },
];

/** Where the browser fetches an agreement from, under the site's base path. */
export const agreementUrl = (a: ProviderAgreement, base = '/') => `${base.endsWith('/') ? base : `${base}/`}${a.file}`;
