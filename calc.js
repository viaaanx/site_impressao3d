// Contas do negócio. Sem DOM aqui: dá para testar com `node --test`.
export const CFG_PADRAO = {
  id: 'cfg', u: 0, feito: false, modelo: '',
  impressora: 3000, vida: 3000, watts: 120, kwh: 0.95, kg: 100,
  falha: 10, emb: 2, hora: 15, margem: 20, aviso: 200, fixo: 0, meta: 1500,
  // Shopee: tabela vigente desde 01/10/2026. Mercado Livre: aproximado, varia com peso e medidas.
  canais: [
    { nome: 'Direto', faixas: [{ ate: null, pct: 0, fixo: 0 }] },
    { nome: 'Shopee', faixas: [{ ate: 79.99, pct: 20, fixo: 4.5 }, { ate: 99.99, pct: 14, fixo: 16 }, { ate: 199.99, pct: 14, fixo: 20 }, { ate: null, pct: 14, fixo: 26 }] },
    { nome: 'Mercado Livre', faixas: [{ ate: 78.99, pct: 14, fixo: 6.75 }, { ate: null, pct: 14, fixo: 16.15 }] },
  ],
};
export const COLECOES = ['pecas', 'filamentos', 'pedidos', 'vinculos', 'encaixes'];
export const PARTES = [
  ['filamento', 'Filamento', '#2F6FDE'], ['energia', 'Energia', '#F5B81C'], ['desgaste', 'Desgaste da impressora', '#5E8A84'],
  ['falhas', 'Reserva para falhas', '#D8433B'], ['embalagem', 'Embalagem e extras', '#B98A56'], ['maoObra', 'Trabalho manual', '#7A4FBF'],
];
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const n0 = (v) => (Number.isFinite(v) ? v : 0);

// lote: quantas peças o cliente leva. junto: vai tudo no mesmo pacote, então a embalagem é dividida.
export function custo(p, c, lote = 1, junto = true) {
  const q = Math.max(1, n0(p.qtd)), horas = (n0(p.h) + n0(p.m) / 60) / q, gramas = n0(p.g) / q;
  const filamento = (gramas / 1000) * c.kg, energia = (horas * c.watts * c.kwh) / 1000;
  const desgaste = c.vida > 0 ? (horas * c.impressora) / c.vida : 0;
  const falhas = ((filamento + energia + desgaste) * c.falha) / 100;
  const embalagem = c.emb / (junto ? Math.max(1, lote) : 1) + n0(p.extras), maoObra = (n0(p.manual) / 60) * c.hora;
  return { filamento, energia, desgaste, falhas, embalagem, maoObra, horas, gramas: gramas * (1 + c.falha / 100),
    total: filamento + energia + desgaste + falhas + embalagem + maoObra };
}
export function taxa(preco, canal) {
  const f = canal.faixas.find((x) => x.ate == null || preco <= x.ate) || canal.faixas.at(-1);
  return preco > 0 ? r2((preco * f.pct) / 100 + f.fixo) : 0;
}
// Menor preço que cobre custo, taxa e margem, respeitando as faixas do canal.
export function preco(custoTotal, canal, margem, redondo = true) {
  let min = 0;
  for (const f of canal.faixas) {
    const div = 1 - f.pct / 100 - margem / 100;
    if (div > 0) {
      const base = Math.max((custoTotal + f.fixo) / div, min);
      const p = redondo ? r2(Math.ceil(r2(base + 0.1)) - 0.1) : Math.ceil(r2(base * 100)) / 100;
      if (f.ate == null || p <= f.ate) return p;
    }
    min = f.ate == null ? min : r2(f.ate + 0.01);
  }
  return null;
}
export const GASTOU = ['Imprimindo', 'Pronto', 'Entregue'];
// maq = { vinculos, lista, estado, encaixes }: impressões lidas da impressora, ligadas a pedidos, e o rolo cadastrado de cada encaixe.
// Kit: a peça só fica pronta depois de várias mesas (o.mesas), e cada impressão vale uma fração dela. O peso de cada mesa é o digitado (v.g), o lido da impressora (arq.g) ou a média.
const mesasDe = (o) => Math.max(1, n0(o.mesas));
const ligadas = (o, maq) => (maq?.vinculos || []).filter((v) => !v.del && v.pedidoId === o.id).map((v) => {
  const i = maq.lista.find((x) => x.id === v.id), agora = maq.estado?.id === v.id ? maq.estado : null;
  const pecas = v.pecas / mesasDe(o);
  return { pecas, g: v.g > 0 ? v.g : (i || agora)?.arq?.g > 0 ? (i || agora).arq.g : (o.gPeca ?? o.gramas) * pecas, uso: i?.uso || agora?.uso, ok: i?.situacao === 'terminou', pct: i ? (i.situacao === 'terminou' ? 100 : n0(i.pct)) : n0(agora?.pct) };
});
export const feitas = (o, maq) => Math.round(ligadas(o, maq).reduce((s, l) => s + (l.ok ? l.pecas : 0), 0) * 1e6) / 1e6;
export const mesasFeitas = (o, maq) => ({ prontas: ligadas(o, maq).filter((l) => l.ok).length, total: Math.ceil(o.qtd / Math.max(1, n0(o.porMesa))) * mesasDe(o) });
export function gasto(o, maq) {
  if (!GASTOU.includes(o.status)) return 0;
  const l = ligadas(o, maq), real = l.reduce((s, x) => s + (x.g * x.pct) / 100, 0);
  if (o.status === 'Imprimindo' && l.length) return real;
  if (o.status === 'Imprimindo' && maq?.estado?.id) return 0; // a impressora está ligada ao painel: só conta depois de saber qual impressão é
  if (l.length && feitas(o, maq) >= o.qtd) return real;
  return l.length ? Math.max(real, (o.gPeca ?? o.gramas) * o.qtd) : o.gramas * o.qtd;
}
// Divide uma impressão entre os rolos que a impressora puxou: { filId: fração }. Sem essa leitura, vale o rolo informado no pedido.
export function rateio(uso, maq, padrao) {
  const l = uso || [], t = l.reduce((a, x) => a + n0(x.pct), 0), r = {};
  for (const x of l) { const f = t ? n0(x.pct) / t : 1 / l.length, id = maq?.encaixes?.find((e) => !e.del && e.id === x.troca)?.filId || padrao || ''; r[id] = (r[id] || 0) + f; }
  return l.length ? r : { [padrao || '']: 1 };
}
export const principal = (uso, maq, padrao) => Object.entries(rateio(uso, maq, padrao)).sort((a, b) => b[1] - a[1])[0][0];
// Quantos gramas um pedido tirou de cada rolo.
export function consumo(o, maq) {
  const r = {}, soma = (uso, g) => { for (const [id, f] of Object.entries(rateio(uso, maq, o.filId))) r[id] = (r[id] || 0) + g * f; };
  let falta = gasto(o, maq); if (!falta) return r; const l = ligadas(o, maq);
  for (const x of l) { const g = (x.g * x.pct) / 100; soma(x.uso, g); falta -= g; }
  if (falta > 0) soma(l.flatMap((x) => x.uso || []), falta);
  return r;
}
// Impressões que não são de pedido: teste, para vender depois ou ainda sem resposta. Vale o peso informado ou o lido da impressora.
export const SOLTAS = ['teste', 'estoque'];
const avulsas = (id, maq) => {
  const vs = (maq?.vinculos || []).filter((v) => !v.del), todas = [...(maq?.lista || []), ...(maq?.estado?.id ? [maq.estado] : [])];
  const soltas = [...vs.filter((v) => SOLTAS.includes(v.pedidoId)), ...todas.filter((i) => i.arq?.g > 0 && !vs.some((v) => v.id === i.id)).map((i) => ({ id: i.id }))];
  return soltas.reduce((s, v) => {
    const i = maq.lista.find((x) => x.id === v.id), a = maq.estado?.id === v.id ? maq.estado : null, g = v.g > 0 ? v.g : n0((i || a)?.arq?.g), pct = i ? (i.situacao === 'terminou' ? 100 : n0(i.pct)) : a ? n0(a.pct) : 100;
    return g > 0 ? s + ((g * pct) / 100) * (rateio(i?.uso || a?.uso || v.uso, maq, '')[id] || 0) : s;
  }, 0);
};
export function resta(fil, pedidos, maq) {
  return fil.g - n0(fil.testes) - avulsas(fil.id, maq) - pedidos.reduce((s, o) => s + (consumo(o, maq)[fil.id] || 0), 0);
}
// Rolo cadastrado que combina com a cor lida pela impressora, só quando não há dúvida.
export function roloPelaCor(cor, fils) {
  const n = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)) : null), a = n(cor); if (!a) return null;
  const l = fils.map((f) => [f, n(f.cor)]).filter(([, b]) => b).map(([f, b]) => [f, Math.hypot(...a.map((x, k) => x - b[k]))]).sort((x, y) => x[1] - y[1]);
  return l.length && l[0][1] < 70 && (l.length < 2 || l[1][1] - l[0][1] > 25) ? l[0][0] : null;
}
export const pecaDaImpressao = (nome, pecas) => { const n = limpo(nome), l = n ? pecas.filter((p) => limpo(p.nome) === n || (p.arq && limpo(p.arq.nome) === n)) : []; return l.length === 1 ? l[0] : null; };
const limpo = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\.(gcode|3mf|stl)/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// Só liga sozinho quando um único pedido aberto combina com o nome da impressão.
export function pedidoDaImpressao(nome, abertos, pecas) {
  const n = limpo(nome); if (!n) return null;
  const c = abertos.filter((o) => { const p = pecas.find((x) => x.id === o.pecaId); return limpo(o.nome) === n || (p?.arq && limpo(p.arq.nome) === n); });
  return c.length === 1 ? c[0] : null;
}
// As outras mesas de um kit chegam com o mesmo nome da primeira: seguem para o mesmo pedido.
export function kitDaImpressao(nome, abertos, maq) {
  const n = limpo(nome); if (!n) return null;
  const nomeDe = (id) => limpo((maq.estado?.id === id ? maq.estado : maq.lista.find((x) => x.id === id))?.nome);
  const c = abertos.filter((o) => mesasDe(o) > 1 && maq.vinculos.some((v) => !v.del && v.pedidoId === o.id && nomeDe(v.id) === n));
  return c.length === 1 ? c[0] : null;
}
// A última impressão com o mesmo nome diz o que esta é: mesmo pedido, teste ou para vender.
export function destinoDe(nome, abertos, pecas, maq) {
  const o = pedidoDaImpressao(nome, abertos, pecas) || kitDaImpressao(nome, abertos, maq); if (o) return { pedidoId: o.id };
  const n = limpo(nome); if (!n) return null;
  for (const i of maq.lista) { if (limpo(i.nome) !== n) continue; const v = maq.vinculos.find((x) => !x.del && x.id === i.id); if (v) return SOLTAS.includes(v.pedidoId) ? { pedidoId: v.pedidoId, g: v.g || null } : null; }
  return null;
}
// O que já saiu da impressora, uma vez por nome, com peso e tempo para calcular o preço.
export function impressas(maq, pedidos) {
  const r = new Map();
  for (const i of [...(maq.estado?.id ? [maq.estado] : []), ...maq.lista]) {
    const n = limpo(i.nome); if (!n || r.has(n)) continue;
    const v = maq.vinculos.find((x) => !x.del && x.id === i.id), o = v && pedidos.find((x) => x.id === v.pedidoId), a = i.arq;
    const p = { id: `i:${n}`, nome: String(i.nome).replace(/(\.gcode)?(\.3mf)?$/i, '').replace(/_+/g, ' ').trim(), qtd: 1, mesas: 1 };
    let g, h;
    if (o) { p.qtd = Math.max(1, n0(o.porMesa)); p.mesas = mesasDe(o); g = (o.gPeca ?? o.gramas) * p.qtd; h = o.horas * p.qtd; }
    else if (a?.g > 0) { p.mesas = Math.max(1, n0(a.mesas)); g = p.mesas > 1 ? a.gTotal : a.g; h = p.mesas > 1 ? a.hTotal : a.h; }
    else if (i.situacao === 'terminou' && i.fim) { g = n0(v?.g); h = (new Date(i.fim) - new Date(i.inicio)) / 36e5; } else continue;
    const min = Math.round(n0(h) * 60); r.set(n, { ...p, g: Math.round(n0(g) * 10) / 10, h: Math.floor(min / 60), m: min % 60 });
  }
  return [...r.values()];
}
export const mesmoNome = (a, b) => limpo(a) === limpo(b);
// Peso que não fecha costuma ser o do kit inteiro repetido em cada peça.
export const pesoEstranho = (g, qtd) => (g * qtd > 1000 ? (qtd > 1 ? 'kit' : 'peso') : '');
// Corrige peso e tempo de um pedido mexendo só na parte do custo que depende deles.
export function corrigir(o, g, horas, c) {
  const ant = o.gPeca ?? o.gramas / (1 + c.falha / 100); if (Math.abs(g - ant) < .05 && Math.abs(horas - o.horas) < 1 / 120) return o;
  const parte = (x, h) => custo({ g: x, h, m: 0, qtd: 1, manual: 0, extras: 0 }, c).total;
  return { ...o, gPeca: g, horas, gramas: g * (1 + c.falha / 100), custo: o.custo + parte(g, horas) - parte(ant, o.horas) };
}
export const lucro = (o) => (o.preco - o.taxa - o.custo) * o.qtd;
export const ficaParaEle = (o) => lucro(o) + o.maoObra * o.qtd;
export function mes(pedidos, ym, c) {
  const l = pedidos.filter((o) => o.status === 'Entregue' && (o.entregueEm || o.data).startsWith(ym));
  return { lista: l, vendas: l.reduce((s, o) => s + o.preco * o.qtd, 0), fica: l.reduce((s, o) => s + ficaParaEle(o), 0) - (l.length ? c.fixo : 0) };
}
export function lerNumero(t) {
  let s = String(t ?? '').replace(/[^\d.,-]/g, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s); return Number.isFinite(n) ? n : 0;
}
// Divide n camadas entre as partes, garantindo ao menos uma para cada parte com valor.
export function camadas(partes, n) {
  const v = partes.filter((p) => p.valor > 0); const t = v.reduce((s, p) => s + p.valor, 0);
  if (!t) return [];
  const q = v.map((p) => Math.max(1, Math.round((p.valor / t) * n)));
  let d = n - q.reduce((a, b) => a + b, 0);
  while (d) { const i = q.indexOf(Math.max(...q)); q[i] += Math.sign(d); d -= Math.sign(d); }
  return v.flatMap((p, i) => Array(q[i]).fill(p.cor));
}
// Junta dois aparelhos: para cada registro, vale a edição mais recente.
export function juntar(a, b) {
  const out = { cfg: (b.cfg?.u || 0) > (a.cfg?.u || 0) ? b.cfg : a.cfg };
  for (const k of COLECOES) {
    const m = new Map((a[k] || []).map((x) => [x.id, x]));
    for (const x of b[k] || []) if (!m.has(x.id) || x.u > m.get(x.id).u) m.set(x.id, x);
    out[k] = [...m.values()];
  }
  return out;
}

// Quanto o cliente ainda deve. Nos marketplaces o pagamento passa pela plataforma, então não entra aqui.
export function aReceber(o, cfg) {
  if (o.status === 'Cancelado' || o.canal !== cfg.canais[0].nome) return 0;
  if (o.pago == null && o.status === 'Entregue') return 0; // pedidos antigos, de antes deste controle
  return Math.max(0, Math.round((o.preco * o.qtd - n0(o.pago)) * 100) / 100);
}
