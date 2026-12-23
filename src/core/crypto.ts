// Le secret voyage dans la partie #… du lien : le navigateur ne l'envoie à aucun serveur.
// Les relais ne voient que des messages chiffrés ; chaque message est signé par son auteur.

const enc = new TextEncoder(), dec = new TextDecoder()
type Bytes = Uint8Array<ArrayBuffer>
export const hex = (b: Bytes) => Array.from(b, x => x.toString(16).padStart(2, '0')).join('')
const unhex = (s: string): Bytes => new Uint8Array((s.match(/../g) ?? []).map(x => parseInt(x, 16)))
const b64 = (b: Bytes) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s) }
const unb64 = (s: string): Bytes => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const sha = async (s: string): Promise<Bytes> => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))

const EC = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' }

export type Me = { id: string; pub: string; priv: CryptoKey; jwk: JsonWebKey }
const idOf = async (pub: string) => hex((await sha('id' + pub)).slice(0, 12))

export async function makeMe(jwk?: JsonWebKey): Promise<Me> {
  if (!jwk) {
    const kp = await crypto.subtle.generateKey(EC, true, ['sign', 'verify'])
    jwk = await crypto.subtle.exportKey('jwk', kp.privateKey)
  }
  const priv = await crypto.subtle.importKey('jwk', jwk, EC, false, ['sign'])
  const { kty, crv, x, y } = jwk
  const pubKey = await crypto.subtle.importKey('jwk', { kty, crv, x, y }, EC, true, ['verify'])
  const pub = hex(new Uint8Array(await crypto.subtle.exportKey('raw', pubKey)))
  return { id: await idOf(pub), pub, priv, jwk }
}

export const newSecret = () => hex(crypto.getRandomValues(new Uint8Array(16)))
/** lien = secret (128 bits) + empreinte du créateur (96 bits) */
export const parseCode = (s: string) => {
  const m = s.match(/(?:^|#|\s)([0-9a-f]{32})([0-9a-f]{24})(?![0-9a-f])/i)
  return m && { secret: m[1].toLowerCase(), hostId: m[2].toLowerCase(), code: (m[1] + m[2]).toLowerCase() }
}
export const topicOf = async (secret: string) => hex((await sha('topic' + secret)).slice(0, 16))

export async function makeBox(secret: string, me: Me) {
  const key = await crypto.subtle.importKey('raw', await sha('key' + secret), 'AES-GCM', false, ['encrypt', 'decrypt'])
  const known = new Map<string, { id: string; key: CryptoKey }>()
  return {
    async seal(body: object): Promise<string> {
      const b = JSON.stringify(body)
      const s = b64(new Uint8Array(await crypto.subtle.sign(SIG, me.priv, enc.encode(b))))
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify({ p: me.pub, s, b }))))
      const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12)
      return b64(out)
    },
    /** Renvoie null si le message est illisible, falsifié ou mal signé. */
    async open(payload: string): Promise<{ from: string; body: any } | null> {
      try {
        const raw = unb64(payload)
        const { p, s, b } = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12))))
        let who = known.get(p)
        if (!who) {
          who = { id: await idOf(p), key: await crypto.subtle.importKey('raw', unhex(p), EC, false, ['verify']) }
          if (known.size < 50) known.set(p, who)
        }
        return (await crypto.subtle.verify(SIG, who.key, unb64(s), enc.encode(b))) ? { from: who.id, body: JSON.parse(b) } : null
      } catch { return null }
    },
  }
}
export type Box = Awaited<ReturnType<typeof makeBox>>
