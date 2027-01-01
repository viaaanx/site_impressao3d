// Catálogo público: o que vai para /catalogo. As fotos e as peças ficam na nuvem, fora dos dados do negócio.
import { chamar, nuvem, renovar, sessaoAtual } from './store.js';
const PASTA = '/storage/v1/object/vitrine';
export const foto = (f, pequena) => `${nuvem.url}/storage/v1/object/public/vitrine/${pequena ? f.replace(/\.jpg$/, '-p.jpg') : f}`;
export const ENDERECO = 'willabprint.vercel.app/catalogo';
export async function lerVitrine() {
  const [[loja], itens] = await Promise.all([chamar('/rest/v1/loja?select=*'), chamar('/rest/v1/vitrine?select=*&order=ordem,criado.desc')]);
  return { loja: loja || null, itens };
}
const volta = { Prefer: 'return=representation' };
export const salvarLoja = async (slug, d) => (await chamar(`/rest/v1/loja?slug=eq.${slug}`, { method: 'PATCH', headers: volta, body: JSON.stringify(d) }))[0];
export const criarLoja = async (d) => (await chamar('/rest/v1/loja', { method: 'POST', headers: volta, body: JSON.stringify({ ...d, user_id: sessaoAtual().uid }) }))[0];
export async function salvarItem(d) {
  const { id, user_id, criado, ...x } = d;
  const r = id ? await chamar(`/rest/v1/vitrine?id=eq.${id}`, { method: 'PATCH', headers: volta, body: JSON.stringify(x) }) : await chamar('/rest/v1/vitrine', { method: 'POST', headers: volta, body: JSON.stringify({ ...x, user_id: sessaoAtual().uid }) });
  if (!r?.[0]) throw new Error('sumiu'); return r[0];
}
export const ordenar = (l) => Promise.all(l.map((x) => chamar(`/rest/v1/vitrine?id=eq.${x.id}`, { method: 'PATCH', body: JSON.stringify({ ordem: x.ordem }) })));
async function arquivo(caminho, op) {
  await renovar(); const r = await fetch(nuvem.url + PASTA + caminho, { ...op, headers: { apikey: nuvem.chave, Authorization: `Bearer ${sessaoAtual().access_token}`, ...op.headers } });
  if (!r.ok) throw new Error('foto');
}
// Redesenhar a foto deixa ela leve e tira os dados escondidos do celular, como o lugar onde foi tirada.
async function reduzir(img, lado, q) {
  const e = Math.min(1, lado / Math.max(img.width, img.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * e), height: Math.round(img.height * e) }), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', q)); if (!b) throw new Error('foto'); return b;
}
export async function prepararFoto(f) {
  const img = await createImageBitmap(f, { imageOrientation: 'from-image' }); let g = await reduzir(img, 1280, .84); if (g.size > 9e5) g = await reduzir(img, 1080, .7);
  const p = await reduzir(img, 480, .8); img.close?.(); return { g, p, url: URL.createObjectURL(p) };
}
export async function enviarFoto(slug, { g, p }) {
  const n = `${slug}/${crypto.randomUUID()}`, h = { 'Content-Type': 'image/jpeg', 'Cache-Control': 'max-age=31536000' };
  await arquivo(`/${n}-p.jpg`, { method: 'POST', body: p, headers: h }); await arquivo(`/${n}.jpg`, { method: 'POST', body: g, headers: h }); return `${n}.jpg`;
}
export const apagarFotos = (l) => (l.length ? arquivo('', { method: 'DELETE', body: JSON.stringify({ prefixes: l.flatMap((f) => [f, f.replace(/\.jpg$/, '-p.jpg')]) }), headers: { 'Content-Type': 'application/json' } }).catch(() => {}) : null);
export const apagarItem = (x) => chamar(`/rest/v1/vitrine?id=eq.${x.id}`, { method: 'DELETE' }).then(() => apagarFotos(x.fotos));
// Só números, com o 55 na frente. Devolve '' se não parece telefone.
export function telefone(t) { const n = String(t || '').replace(/\D/g, '').replace(/^0+/, ''); return n.length === 10 || n.length === 11 ? `55${n}` : n.length >= 12 && n.length <= 15 ? n : ''; }
