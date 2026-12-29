// Arquivos dos modelos: ficam neste aparelho (IndexedDB) e, com a nuvem ligada, também no Supabase Storage.
import { nuvem, temNuvem, logado, renovar, sessaoAtual } from './store.js';
const banco = () => new Promise((ok, no) => { const r = indexedDB.open('camada', 1); r.onupgradeneeded = () => r.result.createObjectStore('modelos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const op = async (modo, f) => { const d = await banco(); return new Promise((ok, no) => { const t = d.transaction('modelos', modo), r = f(t.objectStore('modelos')); t.oncomplete = () => { d.close(); ok(r.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); };
async function remoto(id, op = {}) {
  await renovar(); const s = sessaoAtual();
  const r = await fetch(`${nuvem.url}/storage/v1/object/${op.method ? '' : 'authenticated/'}modelos/${s.uid}/${id}`, { ...op, headers: { apikey: nuvem.chave, Authorization: `Bearer ${s.access_token}`, ...op.headers } });
  if (!r.ok) throw new Error('arquivo'); return r;
}
export async function enviar(id, blob) {
  if (!temNuvem() || !logado()) return false;
  try { await remoto(id, { method: 'POST', body: blob, headers: { 'x-upsert': 'true', 'Content-Type': 'application/octet-stream' } }); return true; } catch { return false; }
}
export const local = (id) => op('readonly', (s) => s.get(id)).catch(() => null);
export async function guardar(id, blob) { let aqui = true; try { await op('readwrite', (s) => s.put(blob, id)); } catch { aqui = false; } const la = await enviar(id, blob); return { aqui, nuvem: la }; }
export async function pegar(id) { return (await local(id)) || (temNuvem() && logado() ? baixarNuvem(id) : null); }
async function baixarNuvem(id) { const b = await (await remoto(id)).blob(); op('readwrite', (s) => s.put(b, id)).catch(() => {}); return b; }
