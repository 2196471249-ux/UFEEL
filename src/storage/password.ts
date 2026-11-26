export const UF_PBKDF2_ITERS = 100_000;

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function ufSalt(): string {
  return toHex(crypto.getRandomValues(new Uint8Array(16)));
}

// Keep the existing UTF-8, PBKDF2-HMAC-SHA256 and hex format so prior accounts still work.
export async function ufHashPw(password: string, saltHex: string): Promise<string> {
  if (!crypto.subtle) throw new Error('请在 HTTPS 或 localhost 下使用本地账号。');
  if (!/^[0-9a-f]{32}$/i.test(saltHex)) throw new Error('无法读取此账号的密码校验信息。');

  const salt = new Uint8Array(16);
  for (let index = 0; index < salt.length; index += 1) {
    salt[index] = Number.parseInt(saltHex.slice(index * 2, index * 2 + 2), 16);
  }
  const passwordKey = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'],
  );
  const hash = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    hash: 'SHA-256',
    salt,
    iterations: UF_PBKDF2_ITERS,
  }, passwordKey, 256);
  return toHex(new Uint8Array(hash));
}

export function ufEqHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}
