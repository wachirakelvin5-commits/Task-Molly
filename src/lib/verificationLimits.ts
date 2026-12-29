// Limits on provider verification uploads (selfie, ID, permit or certificate).
// The files are saved as data URLs inside one Firestore record (providerVerifications), which
// can't be larger than 1 MiB, so each file gets its own share of that.
// Keep these in step with isValidUpload() in firestore.rules.

export type VerificationUploadKind = 'selfie' | 'idDocument' | 'credential';

/** Longest data URL (in characters) the database accepts for each file. */
export const MAX_DATA_URL_CHARS: Record<VerificationUploadKind, number> = {
  selfie: 200_000,
  idDocument: 400_000,
  credential: 400_000,
};

/** Photos are turned into JPEG in the browser; PDFs are saved as they are. */
export const ALLOWED_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

/** Roughly how big a file can be before it turns into a data URL that's too long. */
export function maxFileKb(kind: VerificationUploadKind): number {
  return Math.floor((MAX_DATA_URL_CHARS[kind] * 3) / 4 / 1024) - 1;
}

function dataUrlType(dataUrl: string): string | null {
  const match = /^data:([a-z0-9.+/-]+);base64,/i.exec(dataUrl);
  return match ? match[1].toLowerCase() : null;
}

/**
 * Checks a file once it has been read (and, for photos, shrunk). Returns a message for the
 * provider when the database would refuse it, or null when it's fine.
 */
export function uploadProblem(kind: VerificationUploadKind, dataUrl: string): string | null {
  const type = dataUrlType(dataUrl);
  if (!type || !(ALLOWED_UPLOAD_TYPES as readonly string[]).includes(type)) {
    return kind === 'selfie'
      ? 'Please use a JPG, PNG or WebP photo.'
      : 'Please use a JPG, PNG or WebP photo, or a PDF.';
  }
  if (kind === 'selfie' && type === 'application/pdf') return 'Please use a photo for the selfie.';
  if (dataUrl.length > MAX_DATA_URL_CHARS[kind]) {
    return type === 'application/pdf'
      ? `This PDF is too large. Please use one under ${maxFileKb(kind)} KB, or upload a photo of the document instead.`
      : 'This photo is too large even after shrinking it. Please try a smaller photo.';
  }
  return null;
}
