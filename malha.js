// Extrai a peça em 3D de um projeto .3mf ou de um .stl. Roda em segundo plano (Worker) quando dá.
import { abrirZip } from './ler3mf.js';
const LIMITE = 1500000; // triângulos
const attr = (t, a) => t.match(new RegExp(`(?:^|\\s)${a}="([^"]*)"`))?.[1];
const mat = (t) => { const m = (t || '').trim().split(/\s+/).map(Number); return m.length === 12 && m.every(Number.isFinite) ? m : null; };
const mult = (a, b) => { // aplica a e depois b
  if (!a || !b) return a || b; const r = Array(12);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j] + (i === 3 ? b[9 + j] : 0);
  return r;
};
function lerModelo(xml) {
  const obj = {}; let p = 0;
  while ((p = xml.indexOf('<object', p)) >= 0) {
    const cab = xml.slice(p, xml.indexOf('>', p)), fim = xml.indexOf('</object>', p), f = fim < 0 ? xml.length : fim, o = { v: [], t: [], c: [] };
    const tm = xml.indexOf('<mesh', p);
    if (tm >= 0 && tm < f) {
      let m; const rv = /<vertex\s+x="([^"]+)"\s+y="([^"]+)"\s+z="([^"]+)"/g; rv.lastIndex = tm; while ((m = rv.exec(xml)) && m.index < f) o.v.push(+m[1], +m[2], +m[3]);
      const rt = /<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"/g; rt.lastIndex = tm; while ((m = rt.exec(xml)) && m.index < f) { o.t.push(+m[1], +m[2], +m[3]); if (o.t.length > LIMITE * 3) throw new Error('grande'); }
    } else for (const [x] of xml.slice(p, f).matchAll(/<component\b[^>]*>/g)) o.c.push({ id: attr(x, 'objectid'), arq: attr(x, 'p:path'), m: mat(attr(x, 'transform')) });
    obj[attr(cab, 'id')] = o; p = f;
  }
  return { obj, itens: [...xml.matchAll(/<item\b[^>]*>/g)].map(([x]) => ({ id: attr(x, 'objectid'), arq: attr(x, 'p:path'), m: mat(attr(x, 'transform')) })) };
}
async function de3mf(buf) {
  const z = await abrirZip(buf, (n) => /^3D\/.*\.model$/i.test(n)), mod = {};
  for (const [n, b] of Object.entries(z)) mod['/' + n] = lerModelo(new TextDecoder().decode(b));
  const raiz = '/3D/3dmodel.model', usos = [];
  const andar = (arq, id, m, nivel) => { const o = mod[arq]?.obj[id]; if (!o || nivel > 8) return; if (o.t.length) usos.push([o, m]); for (const c of o.c) andar(c.arq || arq, c.id, mult(c.m, m), nivel + 1); };
  for (const i of mod[raiz]?.itens || []) andar(i.arq || raiz, i.id, i.m, 0);
  const n = usos.reduce((s, [o]) => s + o.t.length, 0); if (!n) return null; if (n > LIMITE * 3) throw new Error('grande');
  const pos = new Float32Array(n * 3); let k = 0;
  for (const [o, m] of usos) for (const i of o.t) { const x = o.v[i * 3], y = o.v[i * 3 + 1], w = o.v[i * 3 + 2]; if (m) { pos[k++] = x * m[0] + y * m[3] + w * m[6] + m[9]; pos[k++] = x * m[1] + y * m[4] + w * m[7] + m[10]; pos[k++] = x * m[2] + y * m[5] + w * m[8] + m[11]; } else { pos[k++] = x; pos[k++] = y; pos[k++] = w; } }
  return pos;
}
function deStl(buf) {
  const v = new DataView(buf), n = buf.byteLength > 84 ? v.getUint32(80, true) : 0;
  if (n && 84 + n * 50 === buf.byteLength) { if (n > LIMITE) throw new Error('grande'); const p = new Float32Array(n * 9); for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) p[i * 9 + j] = v.getFloat32(96 + i * 50 + j * 4, true); return p; }
  const p = []; for (const m of new TextDecoder().decode(buf).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) p.push(+m[1], +m[2], +m[3]);
  return p.length >= 9 ? new Float32Array(p) : null;
}
// Devolve { pos, dim }: triângulos centralizados, apoiados em z = 0, e o tamanho em mm.
export async function lerMalha(buf, nome) {
  const pos = /\.stl$/i.test(nome) ? deStl(buf) : await de3mf(buf); if (!pos) return null;
  const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
  for (let i = 0; i < pos.length; i += 3) for (let j = 0; j < 3; j++) { const x = pos[i + j]; if (x < a[j]) a[j] = x; if (x > b[j]) b[j] = x; }
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2]]; for (let i = 0; i < pos.length; i += 3) { pos[i] -= c[0]; pos[i + 1] -= c[1]; pos[i + 2] -= c[2]; }
  return { pos, dim: [b[0] - a[0], b[1] - a[1], b[2] - a[2]] };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = async (e) => {
  try { const r = await lerMalha(e.data.buf, e.data.nome); self.postMessage({ r }, r ? [r.pos.buffer] : []); } catch (x) { self.postMessage({ erro: x.message }); }
};
export async function abrirMalha(arquivo, nome) {
  const buf = await arquivo.arrayBuffer();
  if (typeof Worker === 'undefined' || window.PREVIA) return lerMalha(buf, nome);
  return new Promise((ok, no) => { const w = new Worker('/malha.js', { type: 'module' }); w.onmessage = ({ data }) => { w.terminate(); data.erro ? no(new Error(data.erro)) : ok(data.r); }; w.onerror = () => { w.terminate(); no(new Error('leitura')); }; w.postMessage({ buf, nome }, [buf]); });
}
