import {
  clearAccountData, readAccountPreference, STORAGE_WRITE_ERROR, ufCurId, ufRawGet, ufRawSet,
} from './local-data';

type AccountKind = 'phone' | 'email';

interface LocalAccount {
  id: string;
  acct: string;
  kind: AccountKind;
  name: string;
  av: string;
  salt: string;
  hash: string;
  iters: number;
  at: number;
}

type LocalAccounts = Record<string, LocalAccount>;

export function ufAccts(): LocalAccounts {
  const accounts = ufRawGet<LocalAccounts | null>('accounts', null);
  return accounts && typeof accounts === 'object' && !Array.isArray(accounts) ? accounts : {};
}

export function ufAcctsSave(accounts: LocalAccounts): void {
  if (!ufRawSet('accounts', accounts)) throw new Error(STORAGE_WRITE_ERROR);
}

export function ufNewId(): string {
  return 'u' + crypto.randomUUID();
}

export function ufNormAcct(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

export function ufAcctKind(value: string): AccountKind | '' {
  const normalized = ufNormAcct(value);
  if (/^1[3-9]\d{9}$/.test(normalized)) return 'phone';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) return 'email';
  return '';
}

export function ufFindAcct(value: string): LocalAccount | null {
  const normalized = ufNormAcct(value);
  if (!normalized) return null;
  return Object.values(ufAccts()).find(account => ufNormAcct(account?.acct) === normalized) ?? null;
}

export function ufMeAcct(): LocalAccount | null {
  const id = ufCurId();
  const accounts = ufAccts();
  return id && Object.hasOwn(accounts, id) ? accounts[id] ?? null : null;
}

function switchAccount(id: string | null): boolean {
  if (!ufRawSet('curAcct', id)) return false;

  // Reload clears any in-memory work bound to the previous account.
  location.reload();
  return true;
}

export function ufSignIn(id: string): boolean {
  return switchAccount(id);
}

export function ufSignOut(): boolean {
  return switchAccount(null);
}

export function ufDropAcct(id: string): void {
  const accounts = ufAccts();
  if (!Object.hasOwn(accounts, id)) return;

  if (!clearAccountData(id)) throw new Error(STORAGE_WRITE_ERROR);
  delete accounts[id];
  ufAcctsSave(accounts);
  if (readAccountPreference() === id && !ufRawSet('curAcct', null)) throw new Error(STORAGE_WRITE_ERROR);
}
