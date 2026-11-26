const PREFIX = 'ufeel.';
const CURRENT_ACCOUNT = 'curAcct';
const DEVICE_KEYS = new Set([
  'api', 'demo', 'privacy', 'accounts', 'curAcct', 'prices', 'personas', 'loginInviteSeen',
]);
const GUEST_COPY_KEYS = [
  'records', 'moods', 'storyDay', 'diaries', 'tkTickets', 'tkPhone', 'tkHours',
  'memories', 'lastUsage', 'lastText', 'usage', 'personaSel', 'pref', 'prefSkipped', 'memAssist',
] as const;

export const STORAGE_WRITE_ERROR = '浏览器未能保存本地数据，请检查存储设置和可用空间。';
export const STORAGE_ERROR_EVENT = 'ufeel:storage-error';
let accountScope: { id: string | null } | null = null;

function reportWriteError(): void {
  window.dispatchEvent(new Event(STORAGE_ERROR_EVENT));
  console.warn('[UFEEL] ' + STORAGE_WRITE_ERROR);
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): boolean {
  try {
    const serialized = JSON.stringify(value);
    if (serialized === undefined) throw new TypeError('Storage value must be valid JSON');
    localStorage.setItem(key, serialized);
    return true;
  } catch {
    reportWriteError();
    return false;
  }
}

export function ufRawGet<T>(key: string, fallback: T): T {
  return readJson(PREFIX + key, fallback);
}

export function ufRawSet(key: string, value: unknown): boolean {
  return writeJson(PREFIX + key, value);
}

export function readAccountPreference(): string | null {
  const id = ufRawGet<unknown>(CURRENT_ACCOUNT, null);
  return typeof id === 'string' && id ? id : null;
}

export function ufCurId(): string | null {
  return accountScope ? accountScope.id : readAccountPreference();
}

// A queued response must write to the profile where the user sent it, even
// if a different tab switches the preferred account before this tab reloads.
export function bindStorageScope(): () => void {
  const scope = { id: readAccountPreference() };
  accountScope = scope;

  function handleStorageChange(event: StorageEvent): void {
    if (event.key !== null && event.key !== PREFIX + CURRENT_ACCOUNT) return;
    if (event.storageArea === localStorage && readAccountPreference() !== scope.id) {
      location.reload();
    }
  }

  window.addEventListener('storage', handleStorageChange);
  return () => {
    window.removeEventListener('storage', handleStorageChange);
    if (accountScope === scope) accountScope = null;
  };
}

function accountPrefix(id: string): string {
  return `${PREFIX}a${id}.`;
}

function storageKey(key: string): string {
  const id = DEVICE_KEYS.has(key) ? null : ufCurId();
  return (id ? accountPrefix(id) : PREFIX) + key;
}

export const ufStore = {
  get<T>(key: string, fallback: T): T {
    return readJson(storageKey(key), fallback);
  },
  set(key: string, value: unknown): boolean {
    return writeJson(storageKey(key), value);
  },
};

export function ufGuestHasData(): boolean {
  try {
    return GUEST_COPY_KEYS.some(key => Boolean(localStorage.getItem(PREFIX + key)));
  } catch {
    return false;
  }
}

export function ufCopyGuest(): number {
  const id = ufCurId();
  if (!id) return 0;
  const destination = accountPrefix(id);
  let copied = 0;
  let failed = false;
  try {
    for (const key of GUEST_COPY_KEYS) {
      if (localStorage.getItem(destination + key) !== null) continue;
      const guestValue = localStorage.getItem(PREFIX + key);
      if (!guestValue) continue;
      try {
        localStorage.setItem(destination + key, guestValue);
        copied += 1;
      } catch {
        failed = true;
      }
    }
  } catch {
    failed = true;
  }
  if (failed) reportWriteError();
  return copied;
}

function keysWithPrefix(prefix: string): string[] {
  const keys: string[] = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  return keys;
}

export function clearAccountData(id: string): boolean {
  try {
    for (const key of keysWithPrefix(accountPrefix(id))) localStorage.removeItem(key);
    return true;
  } catch {
    reportWriteError();
    return false;
  }
}

export function ufWipeAll(): number {
  try {
    const keys = keysWithPrefix(PREFIX);
    for (const key of keys) localStorage.removeItem(key);
    return keys.length;
  } catch {
    reportWriteError();
    return -1;
  }
}

export function removeLegacyModelKey(): boolean {
  const config = ufRawGet<Record<string, unknown> | null>('api', null);
  if (!config || typeof config !== 'object' || Array.isArray(config)) return true;

  const obsolete = ['key', 'base', 'model'] as const;
  if (!obsolete.some(key => Object.hasOwn(config, key))) return true;

  for (const key of obsolete) delete config[key];
  return ufRawSet('api', config);
}
