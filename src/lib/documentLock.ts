// Locks (encrypts) provider documents in the admin's browser, so the database only ever holds the
// scrambled copy. The passphrase is never saved or sent anywhere: without it nobody can open them.
//
// PBKDF2-SHA-256 turns the passphrase into an AES-256-GCM key. Each locked item carries what is
// needed to open it apart from the passphrase, and is tied to its record id, so a locked copy moved
// to another provider's record won't open.

export const MIN_PASSPHRASE = 12;
const ITERATIONS = 600_000;
const CHECK_TEXT = 'task-molly-document-lock';
const CHECK_ID = 'documentLock';

export interface LockSettings {
  v: 1;
  salt: string;
  iterations: number;
  /** A known text, locked, to tell a right passphrase from a wrong one. */
  check: { iv: string; data: string };
}

export interface LockedData {
  v: 1;
  salt: string;
  iterations: number;
  iv: string;
  data: Uint8Array;
}

/** The key for this visit to the page. Kept in memory only. */
export interface OpenLock {
  key: CryptoKey;
  salt: string;
  iterations: number;
}

export class WrongPassphraseError extends Error {
  constructor() {
    super('That passphrase is not right.');
  }
}

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const text = (s: string) => new TextEncoder().encode(s);
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));

async function deriveKey(passphrase: string, salt: string, iterations: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', text(passphrase.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromB64(salt), iterations },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function encrypt(key: CryptoKey, plain: string, recordId: string) {
  const iv = random(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text(recordId) }, key, text(plain));
  return { iv: toB64(iv), data: new Uint8Array(data) };
}

async function decrypt(key: CryptoKey, iv: string, data: Uint8Array, recordId: string): Promise<string> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromB64(iv), additionalData: text(recordId) }, key, new Uint8Array(data),
  );
  return new TextDecoder().decode(plain);
}

/** First use: makes the settings to save and the key to work with. */
export async function createLock(passphrase: string): Promise<{ settings: LockSettings; lock: OpenLock }> {
  if (passphrase.length < MIN_PASSPHRASE) throw new Error(`Use at least ${MIN_PASSPHRASE} characters.`);
  const salt = toB64(random(16));
  const key = await deriveKey(passphrase, salt, ITERATIONS);
  const { iv, data } = await encrypt(key, CHECK_TEXT, CHECK_ID);
  return {
    settings: { v: 1, salt, iterations: ITERATIONS, check: { iv, data: toB64(data) } },
    lock: { key, salt, iterations: ITERATIONS },
  };
}

/** Every later use: checks the passphrase before anything is locked with it. */
export async function openLock(passphrase: string, settings: LockSettings): Promise<OpenLock> {
  const key = await deriveKey(passphrase, settings.salt, settings.iterations);
  try {
    if ((await decrypt(key, settings.check.iv, fromB64(settings.check.data), CHECK_ID)) !== CHECK_TEXT) throw new Error();
  } catch {
    throw new WrongPassphraseError();
  }
  return { key, salt: settings.salt, iterations: settings.iterations };
}

/** Locks a value, and opens it again to be sure before the caller removes the original. */
export async function lockData(lock: OpenLock, recordId: string, value: unknown): Promise<LockedData> {
  const plain = JSON.stringify(value);
  const { iv, data } = await encrypt(lock.key, plain, recordId);
  if ((await decrypt(lock.key, iv, data, recordId)) !== plain) throw new Error('The locked copy could not be opened again.');
  return { v: 1, salt: lock.salt, iterations: lock.iterations, iv, data };
}

export async function unlockData<T>(lock: OpenLock, recordId: string, locked: LockedData): Promise<T> {
  try {
    return JSON.parse(await decrypt(lock.key, locked.iv, locked.data, recordId)) as T;
  } catch {
    throw new Error('These documents could not be opened.');
  }
}
