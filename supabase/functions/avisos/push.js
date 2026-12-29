// Notificação Web Push sem biblioteca: assinatura VAPID (RFC 8292) e conteúdo cifrado aes128gcm (RFC 8291).
const enc = new TextEncoder(), sub = crypto.subtle, EC = { name: 'ECDH', namedCurve: 'P-256' };
export const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const de64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const cola = (...p) => { const r = new Uint8Array(p.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of p) { r.set(x, i); i += x.length; } return r; };
async function hkdf(salt, ikm, info, n) { const k = await sub.importKey('raw', ikm, 'HKDF', false, ['deriveBits']); return new Uint8Array(await sub.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, n * 8)); }
export async function novaChave() {
  const k = await sub.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { publica: b64(await sub.exportKey('raw', k.publicKey)), privada: await sub.exportKey('jwk', k.privateKey) };
}
export async function cifrar(texto, p256dh, auth) {
  const dele = de64(p256dh), par = await sub.generateKey(EC, true, ['deriveBits']), meu = new Uint8Array(await sub.exportKey('raw', par.publicKey)), salt = crypto.getRandomValues(new Uint8Array(16));
  const comum = new Uint8Array(await sub.deriveBits({ name: 'ECDH', public: await sub.importKey('raw', dele, EC, false, []) }, par.privateKey, 256));
  const ikm = await hkdf(de64(auth), comum, cola(enc.encode('WebPush: info\0'), dele, meu), 32);
  const chave = await sub.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']), iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const c = new Uint8Array(await sub.encrypt({ name: 'AES-GCM', iv }, chave, cola(enc.encode(texto), new Uint8Array([2]))));
  return cola(salt, new Uint8Array([0, 0, 16, 0, 65]), meu, c);
}
export async function assinar(endpoint, chave, contato) {
  const p = (o) => b64(enc.encode(JSON.stringify(o))), t = `${p({ typ: 'JWT', alg: 'ES256' })}.${p({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contato })}`;
  const k = await sub.importKey('jwk', chave.privada, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return `vapid t=${t}.${b64(await sub.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, enc.encode(t)))}, k=${chave.publica}`;
}
// Só os serviços de notificação dos navegadores, para a função não ser usada para chamar outros endereços.
export const permitido = (u) => { try { const { protocol, hostname: h } = new URL(u); return protocol === 'https:' && (h === 'fcm.googleapis.com' || h.endsWith('.push.apple.com') || h.endsWith('.notify.windows.com') || h.endsWith('.push.services.mozilla.com')); } catch { return false; } };
