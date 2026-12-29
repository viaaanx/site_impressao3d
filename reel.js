// Transforma o timelapse da impressora (.avi ou .mp4) em um Reel vertical em MP4. Tudo no aparelho.
import { titulo, imagem, etiqueta, mw, fios, FIO, TINTA, QUENTE } from './posts.js';
export const W = 1080, H = 1920, FPS = 30, INICIO = 1.5, FIM = 2.7, QUADROS = { perto: 'Aproximado', inteiro: 'Inteiro', cheio: 'Tela cheia' };
export const duracao = (seg) => INICIO + seg + FIM;
const DHT = Uint8Array.from(atob('/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6'), (c) => c.charCodeAt(0));
// A A1 grava AVI em MJPEG: cada quadro é um JPEG. O índice pode faltar, então a leitura segue os blocos.
async function lerAvi(arq) {
  const buf = await arq.arrayBuffer(), v = new DataView(buf), u = new Uint8Array(buf), q = [], cc = (p) => String.fromCharCode(u[p], u[p + 1], u[p + 2], u[p + 3]);
  let p = 12; while (p + 8 <= u.length) {
    const id = cc(p), n = v.getUint32(p + 4, true);
    if (id === 'LIST' || id === 'RIFF') { p += 12; continue; }
    if (/^\d\dd[cb]$/.test(id)) { const f = Math.min(p + 8 + n, u.length); if (n > 100 && u[p + 8] === 0xff && u[p + 9] === 0xd8) q.push([p + 8, f]); } else if (!/^[\w ]{4}$/.test(id)) break;
    p += 8 + n + (n & 1);
  }
  if (!q.length) throw new Error('avi');
  const jpeg = ([a, b]) => { let i = a + 2, tem = false; while (i < b && u[i] === 0xff && u[i + 1] !== 0xda) { if (u[i + 1] === 0xc4) tem = true; i += 2 + v.getUint16(i + 2); } return new Blob(tem ? [u.subarray(a, b)] : [u.subarray(a, a + 2), DHT, u.subarray(a + 2, b)], { type: 'image/jpeg' }); };
  let at = -1, img = null; const quadro = async (k) => { let i = Math.min(q.length - 1, Math.floor(k * q.length)); if (i === at) return img; for (let t = i; t >= 0 && t > i - 5; t--) try { const n = await createImageBitmap(jpeg(q[t])); img?.close?.(); img = n; at = i; return img; } catch {} if (img) return img; throw new Error('avi'); };
  const um = await quadro(.5); return { quadro, w: um.width, h: um.height, n: q.length, fechar() { img?.close?.(); img = null; } };
}
async function lerVideo(arq) {
  const el = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: URL.createObjectURL(arq) });
  await new Promise((ok, no) => { el.onloadeddata = ok; el.onerror = () => no(new Error('video')); setTimeout(() => no(new Error('video')), 15000); });
  if (!Number.isFinite(el.duration) || !el.videoWidth) throw new Error('video');
  let at = -1, fila = Promise.resolve(); const ir = (k) => new Promise((ok) => { const t = Math.min(el.duration - .04, Math.round(k * el.duration * FPS) / FPS); if (t === at) return ok(el); at = t; let fim = false; const f = () => { if (!fim) { fim = true; ok(el); } }; el.addEventListener('seeked', f, { once: true }); setTimeout(f, 1500); el.currentTime = Math.max(0, t); });
  return { quadro: (k) => (fila = fila.then(() => ir(k))), w: el.videoWidth, h: el.videoHeight, n: Math.round(el.duration * FPS), fechar() { URL.revokeObjectURL(el.src); el.removeAttribute('src'); el.load(); } };
}
export const abrirTimelapse = async (arq) => { const c = new Uint8Array(await arq.slice(0, 12).arrayBuffer()); return String.fromCharCode(...c.subarray(8, 11)) === 'AVI' ? lerAvi(arq) : lerVideo(arq); };
export const progresso = (t, seg) => (t < INICIO ? 1 : Math.min(1, (t - INICIO) / seg));

const suave = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
function cobrir(g, el, w, h, x, y, dw, dh, dx) { const e = Math.max(dw / w, dh / h), sw = dw / e, sh = dh / e; g.drawImage(el, (w - sw) * dx, (h - sh) / 2, sw, sh, x, y, dw, dh); }
function cena(g, el, o, k) {
  const { w, h } = o, r = w / h; g.fillStyle = TINTA; g.fillRect(0, 0, W, H); let base = 1390;
  if (o.quadro === 'cheio') { cobrir(g, el, w, h, 0, 0, W, H, o.desloc); const s = g.createLinearGradient(0, 1000, 0, 1600); s.addColorStop(0, '#14323100'); s.addColorStop(1, '#143231f2'); g.fillStyle = s; g.fillRect(0, 1000, W, H - 1000); }
  else if (o.quadro === 'inteiro') { const dh = Math.min(1170, W / r); base = 220 + (1170 - dh) / 2 + dh; cobrir(g, el, w, h, 0, base - dh, W, dh, .5); }
  else cobrir(g, el, w, h, 0, 220, W, 1170, o.desloc);
  const L = 11; FIO.forEach((c, i) => { g.fillStyle = '#ffffff26'; g.fillRect(0, base + i * L, W, L - 3); g.fillStyle = c; g.fillRect(0, base + i * L, W * Math.max(0, Math.min(1, k * 1.04 - i * .01)), L - 3); });
  g.font = '600 62px Rubik'; g.textAlign = 'right'; g.fillStyle = '#fff'; g.fillText(`${Math.round(k * 100)}%`, W - 72, base + 140);
  g.textAlign = 'left'; const t = titulo(g, o.nome, 72, base + 140, W - 340, 62, '#fff', 1); void t; g.font = '400 38px Rubik'; g.fillStyle = '#C5D6D1'; g.fillText(`@${o.arroba}`, 72, base + 200);
}
function abertura(g, el, o, final, k) {
  if (final) cobrir(g, final, final.width, final.height, 0, 0, W, H, .5); else cobrir(g, el, o.w, o.h, 0, 0, W, H, o.desloc);
  const s = g.createLinearGradient(0, 500, 0, 1500); s.addColorStop(0, '#14323100'); s.addColorStop(.7, '#143231d9'); s.addColorStop(1, '#143231'); g.fillStyle = s; g.fillRect(0, 0, W, H);
  g.save(); g.translate(0, 40 * (1 - suave(k * 3))); const y = 1440; g.font = '400 54px Rubik'; g.textAlign = 'left'; g.fillStyle = '#fff';
  if (o.tempo) { g.fillText(`de impressão em ${o.seg} segundos`, 72, y); titulo(g, o.tempo, 72, y - 78, W - 144, 170, '#fff', 1); } else { g.fillText(o.frase, 72, y); titulo(g, o.nome, 72, y - 78, W - 144, 120, '#fff'); }
  fios(g, 72, y + 44, 300, 11); g.restore();
}
function final(g, el, o, foto) {
  g.fillStyle = TINTA; g.fillRect(0, 0, W, H); if (foto) imagem(g, { el: foto, cheia: true }, 0, 0, W, 1300, 0, TINTA); else cobrir(g, el, o.w, o.h, 0, 0, W, 1300, o.desloc);
  fios(g, 0, 1296, W, 11); if (o.preco) etiqueta(g, o.preco, W - 72, 1180, true);
  g.font = '400 42px Rubik'; g.textAlign = 'left'; g.fillStyle = '#C5D6D1'; g.fillText('Encomende pelo direct', 72, 1424); g.font = '600 80px Rubik'; const n = o.nome.length > 22 ? 2 : 1; titulo(g, o.nome, 72, n > 1 ? 1590 : 1510, W - 144, 80, '#fff', n);
  mw(g, 72, n > 1 ? 1626 : 1550, 64, QUENTE); g.font = '500 42px Rubik'; g.fillStyle = '#fff'; g.fillText(`@${o.arroba}`, 156, n > 1 ? 1664 : 1588);
}
// Desenha o instante t. el é o quadro do timelapse daquele instante; foto é a peça pronta, se houver.
export function pintarReel(tela, t, el, o, foto) {
  if (tela.width !== W || tela.height !== H) { tela.width = W; tela.height = H; } const g = tela.getContext('2d'), f = INICIO + o.seg; g.globalAlpha = 1;
  if (t < INICIO) return abertura(g, el, o, foto, t / INICIO);
  if (t < f) return cena(g, el, o, (t - INICIO) / o.seg);
  if (t < f + .45) { cena(g, el, o, 1); const y = H * (1 - suave((t - f) / .45)); g.save(); g.beginPath(); g.rect(0, y, W, H - y); g.clip(); final(g, el, o, foto); g.restore(); if (y > 0) fios(g, 0, y - 28, W, 11); return; }
  final(g, el, o, foto);
}
export async function gerarReel(fonte, o, foto, avancar, parar) {
  if (typeof VideoEncoder === 'undefined') throw new Error('codec'); let cfg = null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42E028']) { const c = { codec, width: W, height: H, bitrate: 9e6, framerate: FPS, avc: { format: 'avc' } }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) { cfg = c; break; } } catch {} }
  if (!cfg) throw new Error('codec');
  const { Muxer, ArrayBufferTarget } = await import('./mp4.js'), alvo = new ArrayBufferTarget(), mux = new Muxer({ target: alvo, video: { codec: 'avc', width: W, height: H, frameRate: FPS }, fastStart: 'in-memory' });
  let erro = null; const enc = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: (e) => { erro = e; } }); enc.configure(cfg);
  const tela = document.createElement('canvas'), n = Math.round(duracao(o.seg) * FPS);
  try {
    for (let i = 0; i < n; i++) {
      if (parar()) return null; if (erro) throw erro; const t = i / FPS, el = await fonte.quadro(progresso(t, o.seg)); pintarReel(tela, t, el, o, foto);
      const q = new VideoFrame(tela, { timestamp: Math.round(t * 1e6), duration: Math.round(1e6 / FPS) }); enc.encode(q, { keyFrame: i % (FPS * 2) === 0 }); q.close();
      while (enc.encodeQueueSize > 6 && !erro) await new Promise((ok) => setTimeout(ok, 4)); if (i % 10 === 0) { avancar(i / n); await new Promise((ok) => setTimeout(ok)); }
    }
    await enc.flush(); if (erro) throw erro; mux.finalize(); return new Blob([alvo.buffer], { type: 'video/mp4' });
  } finally { if (enc.state !== 'closed') enc.close(); }
}
