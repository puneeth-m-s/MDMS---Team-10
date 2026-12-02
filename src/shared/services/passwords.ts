const ITERATIONS = 210_000

function toBase64(bytes: Uint8Array) {
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary)
}

function fromBase64(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0))
}

export function createPasswordSalt() {
  return toBase64(crypto.getRandomValues(new Uint8Array(16)))
}

export async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(salt), iterations: ITERATIONS }, key, 256)
  return toBase64(new Uint8Array(bits))
}

export async function verifyPassword(password: string, salt: string, expectedHash: string) {
  if (!salt || !expectedHash) return false
  const actual = fromBase64(await hashPassword(password, salt))
  const expected = fromBase64(expectedHash)
  if (actual.length !== expected.length) return false
  return actual.reduce((difference, value, index) => difference | (value ^ expected[index]), 0) === 0
}

export function temporaryPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%'
  const random = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(random, (value) => alphabet[value % alphabet.length]).join('')
}

export function resetToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (value) => value.toString(16).padStart(2, '0')).join('')
}
