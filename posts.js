// Arte (canvas) e legenda dos posts. A legenda usa só o que se sabe da peça.
export const FORMATOS = { feed: ['Feed', 1080, 1350], quadrado: ['Quadrado', 1080, 1080], story: ['Story', 1080, 1920] };
export const ESTILOS = { vitrine: 'Vitrine', cheia: 'Foto cheia', ficha: 'Ficha' };
export const TIPOS = { novo: 'Peça nova', encomenda: 'Sob encomenda', bastidores: 'Bastidores' };
const FIO = ['#2F6FDE', '#17A268', '#F5B81C', '#F2541B', '#7A4FBF'], TINTA = '#143231', QUENTE = '#F2541B';
function mw(g, x, y, l, cor) { const e = l / 150, T = 26, L = 124, n = 11; g.fillStyle = cor; for (let i = 0; i < n; i++) { const t = (i + .5) / n, d = .25 * (1 - t), m = []; for (const v of [d, .5 - d, .5 + d, 1 - d].map((k) => k * L).sort((a, b) => a - b)) { const u = m.at(-1); if (u && v <= u[1] + 1) u[1] = Math.max(u[1], v + T); else m.push([v, v + T]); } for (const [a, b] of m) { g.beginPath(); g.roundRect(x + a * e, y + (n - 1 - i) * 9 * e, (b - a) * e, 8 * e, 4 * e); g.fill(); } } }
function linhas(g, txt, w) { const r = []; let a = ''; for (const p of txt.split(/\s+/)) { const t = a ? `${a} ${p}` : p; if (a && g.measureText(t).width > w) { r.push(a); a = p; } else a = t; } if (a) r.push(a); return r; }
function titulo(g, txt, x, y, w, max, cor, qtd = 2) { // y = base da última linha; devolve o topo
  let t = max, l; do { g.font = `600 ${t}px Rubik`; l = linhas(g, txt, w); t -= 4; } while ((l.length > qtd || l.some((k) => g.measureText(k).width > w)) && t > 34);
  g.fillStyle = cor; g.textAlign = 'left'; const a = (t + 4) * 1.08; l.forEach((k, i) => g.fillText(k, x, y - (l.length - 1 - i) * a)); return y - (l.length - 1) * a - (t + 4) * .8;
}
function imagem(g, img, x, y, w, h, raio, fundo) {
  g.save(); g.beginPath(); g.roundRect(x, y, w, h, raio); g.clip(); g.fillStyle = fundo; g.fillRect(x, y, w, h);
  if (img) { const cheia = img.cheia, iw = img.el.width, ih = img.el.height, e = (cheia ? Math.max : Math.min)(w / iw, h / ih) * (cheia ? 1 : .92); g.drawImage(img.el, x + (w - iw * e) / 2, y + (h - ih * e) / 2, iw * e, ih * e); }
  else mw(g, x + w / 2 - 130, y + h / 2 - 86, 260, '#C3D1CC');
  g.restore();
}
function etiqueta(g, txt, x, y, dir) { g.font = '600 46px Rubik'; const w = g.measureText(txt).width + 56, x0 = dir ? x - w : x; g.fillStyle = QUENTE; g.beginPath(); g.roundRect(x0, y, w, 82, 16); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(txt, x0 + 28, y + 57); }
function fios(g, x, y, w, h) { FIO.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y + i * h, w, h - 3, (h - 3) / 2); g.fill(); }); }
export function desenhar(tela, { img, nome, preco, arroba, detalhes, estilo, formato, frase }) {
  const [, W, H] = FORMATOS[formato], g = tela.getContext('2d'); tela.width = W; tela.height = H; const M = 72, story = formato === 'story', ph = story ? 190 : 0; // o story esconde topo e base
  if (estilo === 'cheia') {
    g.fillStyle = '#D5E0DC'; g.fillRect(0, 0, W, H); imagem(g, img, 0, img?.cheia ? 0 : ph + 60, W, img?.cheia ? H : H * .72 - ph, 0, '#D5E0DC'); const gr = g.createLinearGradient(0, H * .45, 0, H); gr.addColorStop(0, '#14323100'); gr.addColorStop(.62, '#143231d9'); gr.addColorStop(1, '#143231'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    const b = H - M - ph; g.font = '500 38px Rubik'; g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(`@${arroba}`, M + 78, b); mw(g, M, b - 36, 58, QUENTE); const t = titulo(g, nome, M, b - 86, W - 2 * M, 92, '#fff'); g.font = '400 38px Rubik'; g.fillStyle = '#ffffffd9'; g.fillText(frase, M, t - 26); if (preco) etiqueta(g, preco, W - M, M + ph, true);
  } else if (estilo === 'ficha') {
    g.fillStyle = '#E9EEEC'; g.fillRect(0, 0, W, H); const y0 = M + ph; mw(g, M, y0, 92, QUENTE); g.font = '500 36px Rubik'; g.fillStyle = TINTA; g.textAlign = 'right'; g.fillText(`@${arroba}`, W - M, y0 + 44);
    const d = detalhes.slice(0, 3), b = H - M - ph, yd = b - 118; g.strokeStyle = '#B9C8C3'; g.lineWidth = 2; g.beginPath(); g.moveTo(M, yd - 34); g.lineTo(W - M, yd - 34); g.stroke();
    d.forEach(([r, v], i) => { const x = M + (i * (W - 2 * M)) / d.length; g.textAlign = 'left'; g.font = '400 30px Rubik'; g.fillStyle = '#48625F'; g.fillText(r, x, yd + 28); g.font = '600 46px Rubik'; g.fillStyle = TINTA; g.fillText(v, x, yd + 86); });
    const t = titulo(g, nome, M, yd - 78, W - 2 * M - (preco ? 310 : 0), 74, TINTA); if (preco) etiqueta(g, preco, W - M, yd - 146, true); imagem(g, img, M, y0 + 106, W - 2 * M, t - 44 - (y0 + 106), 28, '#fff');
  } else {
    g.fillStyle = TINTA; g.fillRect(0, 0, W, H); const b = H - M - ph; g.font = '500 38px Rubik'; g.fillStyle = '#C5D6D1'; g.textAlign = 'left'; g.fillText(`@${arroba}`, M, b); mw(g, W - M - 92, b - 56, 92, QUENTE);
    const t = titulo(g, nome, M, b - 74, W - 2 * M, 84, '#fff'); g.font = '400 38px Rubik'; g.fillStyle = '#C5D6D1'; g.fillText(frase, M, t - 24); const fim = t - 146, topo = story ? ph : 0; imagem(g, img, 0, topo, W, fim - topo, 0, '#E9EEEC'); fios(g, 0, fim - 4, W, 11); if (preco) etiqueta(g, preco, W - M, fim - 118, true);
  }
}
export const FRASES = { novo: 'Acabou de sair da impressora', encomenda: 'Feito sob encomenda', bastidores: 'Como é feito' };
const TAGS = { chaveiro: ['chaveiropersonalizado', 'lembrancinha'], decor: ['decoracao', 'casadecorada'], moto: ['motociclista', 'acessoriosparamoto'], present: ['presentecriativo', 'presentepersonalizado'], util: ['organizacao', 'utilidades'], tecnic: ['pecassobmedida', 'prototipo'] };
const semAc = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export function legenda({ nome, cat, preco, tempo, gramas, tipo, vez }) {
  const n = nome, v = preco ? `Valor: ${preco}.\n` : '', op = {
    novo: [`${n}, recém-saído da impressora.\n\nCada camada aqui foi feita em Joinville, uma por uma.\n${v}\nQuer um? Chama no direct.`, `Mais uma peça pronta: ${n}.\n\nQual cor você escolheria?\n${v}\nEncomendas pelo direct.`, `Olha o que ficou pronto hoje: ${n}.\n\nImpressão 3D feita aqui em Joinville.\n${v}\nGostou? Manda mensagem.`],
    encomenda: [`${n}, feito do jeito que você precisa.\n\nVocê escolhe a cor e a quantidade, eu imprimo.\n${v}\nPeça o seu pelo direct.`, `Precisa de um ou de cinquenta? Eu faço.\n\n${n}, sob encomenda em Joinville.\n${v}\nMe conta sua ideia no direct.`, `Dá para personalizar: ${n}.\n\nCor, tamanho e quantidade a gente combina.\n${v}\nOrçamento pelo direct.`],
    bastidores: [`Parece simples, mas olha o tempo: ${tempo ? `${tempo} de impressão` : 'horas de impressão'} em cada peça.\n\n${n}, camada por camada.\n${v}\nQuer ver mais bastidores? Comenta aqui.`, `Do computador para a mesa: ${n}.\n\n${gramas ? `São ${gramas} g de filamento` : 'É filamento'} derretido e empilhado em camadas finas até virar peça.\n${v}\nO que você quer ver sendo impresso?`, `Bastidores de hoje: ${n}.\n\nA impressora trabalha, eu confiro cada detalhe antes de entregar.\n${v}\nEncomendas pelo direct.`],
  };
  const c = semAc(`${cat || ''} ${nome}`), ex = Object.entries(TAGS).filter(([k]) => c.includes(k)).flatMap(([, t]) => t).slice(0, 4);
  return `${op[tipo][vez % 3].replace(/\n{3,}/g, '\n\n')}\n\n${['impressao3d', 'joinville', 'feitoemjoinville', '3dprint', ...ex].map((t) => '#' + t).join(' ')}`;
}
