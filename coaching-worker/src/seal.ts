import type { Sealer } from './protocol'

/**
 * Seals intake answers and coach notes with AES-GCM before they are stored, using a
 * 256-bit key that lives only in the server's secrets (SEAL_KEY, base64). A copy of the
 * database on its own is unreadable. Each value gets a fresh random 12-byte IV.
 */

const PREFIX = 'v1:'

const b64 = {
  encode: (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)),
  decode: (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)),
}

export async function aesSealer(base64Key: string): Promise<Sealer> {
  const raw = b64.decode(base64Key.trim())
  if (raw.length !== 32) throw new Error('SEAL_KEY must be 32 bytes, base64')
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
  return {
    async seal(text) {
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)))
      const out = new Uint8Array(iv.length + data.length)
      out.set(iv)
      out.set(data, iv.length)
      return PREFIX + b64.encode(out)
    },
    async open(sealed) {
      if (!sealed.startsWith(PREFIX)) throw new Error('unknown seal format')
      const bytes = b64.decode(sealed.slice(PREFIX.length))
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12))
      return new TextDecoder().decode(plain)
    },
  }
}

/** A fresh random key, base64, for tests and for the owner to set as SEAL_KEY. */
export function newSealKey() {
  return b64.encode(crypto.getRandomValues(new Uint8Array(32)))
}
