// Desenhos: tudo é feito de camadas, como sai da impressora.
const interp = (pts, t) => { for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i]; return x + ((y - x) * (t - a)) / (b - a); } return pts.at(-1)[1]; };
const CAP_E = [[0, .2], [.06, .13], [.2, .06], [.4, .02], [.6, .03], [.76, .09], [.88, .18], [.95, .27], [1, .37]];
const CAP_D = [[0, .82], [.06, .94], [.16, .99], [.34, 1], [.41, .97], [.43, .91], [.56, .93], [.7, .91], [.8, .85], [.9, .74], [.96, .65], [1, .56]];
const perfis = {
  capacete: (t) => [interp(CAP_E, t), interp(CAP_D, t)],
  vaso: (t) => { const w = .27 + .13 * Math.sin(t * 4.6 + .35) + .05 * t; return [.5 - w, .5 + w]; },
};
export function objeto(tipo, cores, n, { bico = true, rotulo = '' } = {}) {
  const L = 220, h = 7, topo = 46, H = topo + n * h, mesa = 14; let s = '';
  for (let i = 0; i < n; i++) {
    const [a, b] = perfis[tipo]((i + .5) / n), x = a * L, w = (b - a) * L, y = H - (i + 1) * h, cor = cores[i];
    s += `<g class="cam${cor ? '' : ' falta'}" style="--i:${i}"><rect class="fio" x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${h - .6}" rx="3.2" ${cor ? `style="fill:${cor}"` : ''}/>`;
    if (cor) s += `<rect x="${(x + 4).toFixed(1)}" y="${y + 1.2}" width="${(w - 8).toFixed(1)}" height="1.3" rx=".6" fill="#fff" opacity=".32"/>`;
    const t = (i + .5) / n;
    if (tipo === 'capacete' && t > .42 && t < .7) { const vx = L * (.5 + Math.abs(t - .56) * .35); s += `<rect x="${vx.toFixed(1)}" y="${y}" width="${(b * L - vx + 2).toFixed(1)}" height="${h - .2}" rx="2.6" fill="#143231" opacity="${cor ? .92 : .13}"/>`; }
    s += '</g>';
  }
  const k = cores.filter(Boolean).length, [a, b] = perfis[tipo](Math.min(1, (k + .5) / n)), nx = (a + (b - a) * .5) * L, ny = H - k * h;
  if (bico) s += `<g class="bico" style="--sobe:${k * h}px;--n:${Math.max(k, 1)}"><g transform="translate(${nx.toFixed(1)} ${ny})"><path d="M-13-40h26v20h-26z" fill="#143231"/><path d="M-9-20H9L3.5-3h-7z" fill="#D9A036"/><path d="M-13-34h26M-13-28h26" stroke="#D5E0DC" stroke-width="1.6"/></g></g>`;
  return `<svg class="objeto" viewBox="-12 0 ${L + 24} ${H + mesa}" role="img" aria-label="${rotulo}">${`<rect x="-12" y="${H}" width="${L + 24}" height="7" rx="3.5" fill="#143231"/>`}${s}</svg>`;
}
export function carretel(cor, fr) {
  const f = Math.max(0, Math.min(1, fr)), r0 = 17, r = Math.sqrt(r0 * r0 + f * (46 * 46 - r0 * r0)); let v = '';
  for (let q = r0 + 3; q < r - 1; q += 3.6) v += `<circle r="${q.toFixed(1)}" fill="none" stroke="#fff" stroke-opacity=".28" stroke-width="1"/>`;
  return `<svg viewBox="-54 -54 108 108" aria-hidden="true"><circle r="52" fill="#143231" opacity=".13"/><circle r="52" fill="none" stroke="#143231" stroke-width="2.5"/>${f > 0 ? `<circle r="${r.toFixed(1)}" fill="${cor}" stroke="#143231" stroke-opacity=".35"/>${v}` : ''}<circle r="${r0}" fill="#143231"/><circle r="8" fill="#F5F9F7"/></svg>`;
}
// O W da marca, em camadas.
export function marca(cor = '#F2541B') {
  let s = ''; const T = 26, L = 124, n = 11;
  for (let i = 0; i < n; i++) {
    const t = (i + .5) / n, y = (n - 1 - i) * 9, d = .25 * (1 - t), m = [];
    for (const x of [d, .5 - d, .5 + d, 1 - d].map((v) => v * L).sort((a, b) => a - b)) { const u = m.at(-1); if (u && x <= u[1] + 1) u[1] = Math.max(u[1], x + T); else m.push([x, x + T]); }
    for (const [a, b] of m) s += `<rect x="${a.toFixed(1)}" y="${y}" width="${(b - a).toFixed(1)}" height="8" rx="4" fill="${cor}"/>`;
  }
  return `<svg class="marca-w" viewBox="0 0 150 99" aria-hidden="true">${s}</svg>`;
}
