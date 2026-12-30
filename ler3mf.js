// Lê peso, tempo, cor e foto de um .3mf fatiado no Bambu Studio (é um zip). Tudo no aparelho, sem enviar nada.
async function abrirZip(buf, quer) {
  const v = new DataView(buf), u = new Uint8Array(buf), out = {}; let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip');
  let p = v.getUint32(e + 16, true);
  for (let n = v.getUint16(e + 10, true); n--;) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('zip');
    const met = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), loc = v.getUint32(p + 42, true);
    const nome = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
    if (quer(nome)) {
      const ini = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true), bruto = u.slice(ini, ini + tam);
      out[nome] = met === 0 ? bruto : new Uint8Array(await new Response(new Blob([bruto]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
const attr = (t, a) => t.match(new RegExp(`\\b${a}="([^"]*)"`))?.[1];
export async function ler3mf(buf) {
  const z = await abrirZip(buf, (n) => /^Metadata\/(slice_info\.config|plate_\d+\.png)$/.test(n));
  const xml = z['Metadata/slice_info.config'] ? new TextDecoder().decode(z['Metadata/slice_info.config']) : '';
  const mesas = [...xml.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].map(([, t]) => {
    const m = Object.fromEntries([...t.matchAll(/<metadata\b[^>]*>/g)].map(([x]) => [attr(x, 'key'), attr(x, 'value')]));
    const fil = [...t.matchAll(/<filament\b[^>]*>/g)].map(([x]) => ({ tipo: attr(x, 'type'), cor: attr(x, 'color'), g: +attr(x, 'used_g') || 0 }));
    const obj = [...t.matchAll(/<object\b[^>]*>/g)].filter(([x]) => attr(x, 'skipped') !== 'true').length;
    return { indice: +m.index || 1, segundos: +m.prediction || 0, gramas: +m.weight || fil.reduce((s, f) => s + f.g, 0), objetos: obj || 1, fil };
  }).filter((m) => m.gramas > 0 && m.segundos > 0);
  if (!mesas.length) return null;
  const soma = (k) => mesas.reduce((s, m) => s + m[k], 0);
  // Várias mesas: soma tudo e trata como um kit.
  return { ...mesas[0], gramas: soma('gramas'), segundos: soma('segundos'), objetos: mesas.length > 1 ? 1 : mesas[0].objetos, mesas: mesas.length, png: z[`Metadata/plate_${mesas[0].indice}.png`] || null };
}
