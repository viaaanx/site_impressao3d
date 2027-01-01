import { PARTES, custo, taxa, preco, camadas, resta, lucro, ficaParaEle, mes, lerNumero, n0, feitas, mesasFeitas, SOLTAS, destinoDe, impressas, mesmoNome, pesoEstranho, corrigir, aReceber, rateio, principal, roloPelaCor, pecaDaImpressao } from './calc.js';
import { db, vivos, achar, salvar, substituir, limparExemplos, aoMudar, temNuvem, logado, nuvem, entrar, sair, sincronizar, maquina, lerMaquina, trocarSenha, sessaoAtual, sessaoDoAgente, pedirSenha, criarSenha } from './store.js';
import { ler3mf } from './ler3mf.js';
import { guardar, pegar, enviar, local } from './arquivos.js';
import { objeto, carretel, marca } from './art.js';
import { apresentar, jaViu } from './tour.js';
import { PREFS, situacao, ligar as ligarAvisos, desligar as desligarAvisos, preferir, conferirRolos, lerAvisos, lerNovidade } from './avisos.js';
import { VERSAO, noPC, permissao, lerAgente, configurar, remover, atualizar } from './agente.js';

import { lerVitrine, salvarLoja, criarLoja, salvarItem, apagarItem, apagarFotos, ordenar, prepararFoto, enviarFoto, foto, telefone, ENDERECO } from './vitrine.js';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const R = (v) => BRL.format(Math.abs(v) < .005 ? 0 : v).replace(/\s/g, '\u00a0');
const N = (v, d = 0) => n0(v).toLocaleString('pt-BR', { maximumFractionDigits: d });
const campoN = (v) => (v == null || v === '' ? '' : String(v).replace('.', ','));
const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const mais = (dias) => { const d = new Date(); d.setDate(d.getDate() + dias); return iso(d); };
const dataBR = (s) => s.split('-').reverse().slice(0, 2).join('/');
const tempo = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`; };
const COR = { taxa: '#143231', lucro: '#17A268' }, ST = ['Na fila', 'Imprimindo', 'Pronto', 'Entregue'];
const ACAO = { 'Na fila': 'Começar a imprimir', Imprimindo: 'Terminou', Pronto: 'Entreguei' };
let tela = 'hoje', canal = 0, todos = false, catalogo = null;
let calc = { nome: '', g: 0, h: 0, m: 0, qtd: 1, mesas: 1, manual: 10, extras: 0, cobrar: 0, lote: 1, junto: true };
let blob = null; // arquivo .3mf aberto e ainda não guardado
const maq = () => ({ vinculos: vivos('vinculos'), lista: maquina.lista, estado: maquina.estado, encaixes: vivos('encaixes') });
const hora = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/* ---------- Hoje ---------- */
function prazo(o) {
  if (!o.prazo) return ['', 'Sem prazo'];
  const d = Math.round((new Date(o.prazo + 'T12:00') - new Date(iso() + 'T12:00')) / 864e5);
  if (d < 0) return ['ruim', d === -1 ? 'Venceu ontem' : `Atrasado há ${-d} dias`];
  return d === 0 ? ['logo', 'Para hoje'] : d === 1 ? ['logo', 'Para amanhã'] : ['', `Para ${dataBR(o.prazo)}`];
}
const rolo = (t) => (t.tipo ? E(t.tipo) : t.tem ? 'Não identificado' : 'Vazio'), semTipo = (l) => (l.some((t) => t.tem && !t.tipo) ? '<p class="nota">Rolo sem etiqueta da Bambu não é reconhecido sozinho. Informe o tipo e a cor na tela da impressora ou no Bambu Studio.</p>' : '');
const deve = (o) => aReceber(o, db.cfg);
function linhaPedido(o) {
  const i = ST.indexOf(o.status), [cl, tx] = prazo(o), fil = achar('filamentos', o.filId), cor = fil?.cor || '#5E8A84';
  return `<li class="pedido"><button class="abrir" data-a="editarPedido" data-id="${o.id}">
    <span class="pilha" aria-hidden="true" style="--c:${E(cor)}">${ST.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).reverse().join('')}</span>
    <span class="quem"><b>${o.qtd > 1 ? `${o.qtd}x ` : ''}${E(o.nome)}</b><span>${E(o.cliente || 'Sem nome')}, ${E(o.canal)}</span>${o.status === 'Entregue' ? `<span>Entregue em ${dataBR(o.entregueEm || o.data)}</span>` : `<span class="${cl}">${tx}, ${tempo(o.horas * o.qtd)} de impressão</span>`}${o.status !== 'Imprimindo' ? '' : o.mesas > 1 ? `<span>${mesasFeitas(o, maq()).prontas} de ${mesasFeitas(o, maq()).total} mesas prontas</span>` : feitas(o, maq()) && o.qtd > 1 ? `<span>${feitas(o, maq())} de ${o.qtd} peças prontas</span>` : ''}</span>
    <span class="valor">${R(o.preco * o.qtd)}${o.canal === db.cfg.canais[0].nome && o.pago != null ? `<small class="${deve(o) ? 'logo' : 'bom'}">${deve(o) ? `falta ${R(deve(o))}` : 'pago'}</small>` : ''}</span></button>
    ${o.status === 'Entregue' && deve(o) ? `<div class="acoes"><button class="b menor vazado" data-a="recebi" data-id="${o.id}">Recebi ${R(deve(o))}</button></div>` : ''}${ACAO[o.status] ? `<div class="acoes"><button class="b menor" data-a="avancar" data-id="${o.id}">${ACAO[o.status]}</button>${o.status === 'Pronto' && o.fone ? `<a class="b menor vazado" target="_blank" rel="noopener" href="${zap(o)}">Avisar no WhatsApp</a>` : ''}</div>` : ''}</li>`;
}
const zap = (o) => { const f = o.fone.replace(/\D/g, ''); return `https://wa.me/${f.length > 11 ? f : '55' + f}?text=${encodeURIComponent(`Oi${o.cliente ? `, ${o.cliente.split(' ')[0]}` : ''}! Sua peça (${o.nome}) ficou pronta. Posso levar aí?`)}`; };
/* ---------- Impressora ---------- */
const abertosParaLigar = () => vivos('pedidos').filter((o) => ['Na fila', 'Imprimindo'].includes(o.status));
let trocando = '', achando = ''; // impressão com a pergunta reaberta, e a que espera a escolha do pedido
const impressao = (id) => (maquina.estado?.id === id ? maquina.estado : maquina.lista.find((x) => x.id === id));
const rotuloPedido = (o) => `${o.qtd > 1 ? `${o.qtd}x ` : ''}${o.nome}${o.cliente ? `, ${o.cliente}` : ''}`;
const DESTINO = { teste: 'Uso próprio ou teste', estoque: 'Para vender depois' };
function escolha(id) {
  const v = vivos('vinculos').find((x) => x.id === id), im = impressao(id), o = v && achar('pedidos', v.pedidoId), bot = (d, t, cl = '') => `<button class="b menor vazado ${cl}" data-a="destino" data-id="${E(id)}" data-d="${E(d)}">${t}</button>`;
  if (achando === id) return `<div class="oque"><p><b>De qual pedido?</b></p><div class="botoes">${abertosParaLigar().slice(0, 8).map((x) => bot(x.id, E(rotuloPedido(x)), 'txt')).join('')}${bot('novo', 'Criar pedido para esta impressão')}</div><button class="link" data-a="destino" data-id="${E(id)}" data-d="voltar">Voltar</button></div>`;
  if (!v || trocando === id) return `<div class="oque"><p><b>O que é essa impressão?</b></p><div class="botoes">${bot('pedido', 'Pedido de cliente')}${bot('estoque', DESTINO.estoque)}${bot('teste', DESTINO.teste)}</div>${v ? `<button class="link" data-a="destino" data-id="${E(id)}" data-d="voltar">Deixar como está</button>` : ''}</div>`;
  const lido = im?.arq?.g, kit = o?.mesas > 1, solta = SOLTAS.includes(v.pedidoId);
  return `<div class="oque"><p class="dest"><span><b>${E(o ? rotuloPedido(o) : DESTINO[v.pedidoId] || 'Pedido apagado')}</b>${v.auto ? '<small>Igual à última vez. Confira.</small>' : ''}</span><button class="link" data-a="destino" data-id="${E(id)}" data-d="trocar">Trocar</button></p>${solta || kit ? `<label class="campo"><span>${kit ? 'Peso desta mesa' : 'Peso da impressão'}</span><span class="cx"><input data-peso="${E(id)}" inputmode="decimal" autocomplete="off" value="${v.g > 0 ? campoN(v.g) : ''}" placeholder="${lido ? N(lido, 1) : kit ? N((o.gPeca ?? o.gramas) / o.mesas) : '0'}"><em>g</em></span><small>${lido ? 'Lido da impressora. Só preencha para corrigir.' : kit ? 'Opcional. Em branco, vale a média do kit.' : 'Aparece no app da Bambu antes de imprimir. Desconta do rolo usado.'}</small></label>` : ''}</div>`;
}
// Qual rolo cadastrado está na vaga. t.troca muda a cada rolo encaixado, então a escolha vale até alguém trocar.
const encaixado = (t) => { const e = t?.troca && vivos('encaixes').find((x) => x.id === t.troca), f = e && achar('filamentos', e.filId); return f && !f.del ? f : null; };
function escolhaRolo(t) {
  const f = encaixado(t), e = f && achar('encaixes', t.troca);
  return `<label class="campo"><span>Rolo da vaga ${t.vaga}</span><span class="cx"><select data-vaga="${E(t.troca)}">${opc([['', 'Escolher'], ...vivos('filamentos').map((x) => [x.id, x.nome])], f?.id || '')}</select></span>${e?.auto ? '<small>Escolhido pela cor. Confira.</small>' : ''}</label>`;
}
function ligar(id, pedidoId, { auto = false, g = null } = {}) {
  const v = achar('vinculos', id), im = impressao(id);
  if (SOLTAS.includes(pedidoId)) { salvar('vinculos', { id, pedidoId, pecas: 0, g: (v && !v.del && v.g) || g || (im?.arq?.g ? null : pecaDaImpressao(im?.nome, vivos('pecas'))?.g) || null, uso: im?.uso || null, auto, del: false }); return; }
  if (!pedidoId) { if (v) salvar('vinculos', { ...v, del: true }); return; }
  const o = achar('pedidos', pedidoId), falta = o ? Math.max(1, o.qtd - feitas(o, maq())) : 1;
  salvar('vinculos', { id, pedidoId, pecas: Math.min(o?.porMesa || 1, falta), ...(v && !v.del && v.g > 0 && o?.mesas > 1 ? { g: v.g } : {}), auto, del: false });
  if (o?.status === 'Na fila') salvar('pedidos', { ...o, status: 'Imprimindo' });
}
function conferir() {
  const fils = vivos('filamentos'), vistos = [...(maquina.estado?.ams || []).filter((t) => t.tem), ...(maquina.estado?.uso || []), ...maquina.lista.slice(0, 30).flatMap((i) => i.uso || [])];
  for (const t of vistos) if (t.troca && !db.encaixes.some((e) => e.id === t.troca)) { const f = roloPelaCor(t.cor, fils); if (f) salvar('encaixes', { id: t.troca, filId: f.id, auto: true }); }
  const e = maquina.estado, jaVi = (id) => db.vinculos.some((v) => v.id === id);
  for (const i of [...(e?.id ? [e] : []), ...maquina.lista.filter((x) => Date.now() - new Date(x.inicio) < 2 * 864e5)]) if (!jaVi(i.id)) { const d = destinoDe(i.nome, abertosParaLigar(), vivos('pecas'), maq()); if (d) ligar(i.id, d.pedidoId, { auto: true, g: d.g }); }
  for (const v of vivos('vinculos')) { // o pedido passa a mostrar o rolo que a impressora usou de verdade
    const o = achar('pedidos', v.pedidoId), i = e?.id === v.id ? e : maquina.lista.find((x) => x.id === v.id); if (!o || o.del || o.status !== 'Imprimindo' || !i?.uso?.length) continue;
    const f = principal(i.uso, maq(), o.filId); if (f && f !== o.filId) salvar('pedidos', { ...o, filId: f });
  }
  for (const o of vivos('pedidos')) if (o.status === 'Imprimindo' && feitas(o, maq()) >= o.qtd) { salvar('pedidos', { ...o, status: 'Pronto' }); toast(`${o.nome} ficou pronto`); }
}
// Temperatura: a cor vai do frio ao vermelho conforme esquenta, e o desenho brilha junto.
const TERMO = { bico: { nome: 'Bico', max: 260 }, mesa: { nome: 'Mesa', max: 80 } }; // max: onde a cor chega ao topo
function corCalor(k) {
  const p = [[0, 111, 154, 148], [.35, 245, 184, 28], [.7, 242, 84, 27], [1, 190, 24, 24]], i = Math.max(1, p.findIndex((x) => k <= x[0])), [a, b] = [p[i - 1], p[i]], t = (k - a[0]) / (b[0] - a[0]);
  return `rgb(${[1, 2, 3].map((j) => Math.round(a[j] + (b[j] - a[j]) * t)).join(',')})`;
}
const quente = (q, t) => Math.max(0, Math.min(1, (t.agora - 25) / (TERMO[q].max - 25)));
function recadoCalor(q, t) {
  const d = t.meta - t.agora;
  if (t.meta > 0) return d > 3 ? `Esquentando, faltam ${d}°` : d < -5 ? `Esfriando até ${t.meta}°` : `No ponto, meta de ${t.meta}°`;
  return t.agora >= 50 ? 'Desligando. Ainda queima, não encoste.' : t.agora >= 35 ? 'Esfriando, ainda morno' : 'Frio';
}
const DESENHO = {
  bico: '<path class="metal" d="M42 8h36v26H42z"/><path class="risca" d="M42 15h36M42 21h36M42 27h36"/><path class="cor" d="M44 36h32v12L65 64H55L44 48z"/><path class="cor fio" d="M57.5 66h5v14h-5z"/>',
  mesa: '<path class="onda" d="M34 50c-6-8 6-12 0-20M60 50c-6-8 6-12 0-20M86 50c-6-8 6-12 0-20"/><rect class="cor" x="12" y="60" width="96" height="9" rx="4.5"/><rect class="metal" x="22" y="73" width="76" height="5" rx="2.5"/>',
};
function vCalor(e) {
  if (!e?.bico || !e?.mesa) return '';
  return `<div class="calor">${['bico', 'mesa'].map((q) => { const t = e[q], k = quente(q, t); return `<div class="termo" data-q="${q}" style="--c:${corCalor(k)};--k:${k.toFixed(3)};--f:${t.meta > 0 ? Math.min(1, t.agora / t.meta).toFixed(3) : 0}"><svg viewBox="0 0 120 88" aria-hidden="true"><ellipse class="brilho" cx="60" cy="${q === 'bico' ? 58 : 62}" rx="${q === 'bico' ? 34 : 58}" ry="${q === 'bico' ? 34 : 22}"/>${DESENHO[q]}</svg><div><span>${TERMO[q].nome}</span><b><span data-t>${t.agora}</span>°C</b><i class="regua" ${t.meta > 0 ? '' : 'hidden'}></i><small>${recadoCalor(q, t)}</small></div></div>`; }).join('')}</div>`;
}
const morna = (e) => e?.bico?.agora >= 50 || e?.mesa?.agora >= 40 || e?.bico?.meta > 0;
const terminoEm = (e) => `${e.minutos > 0 ? `Termina às ${hora(new Date(Date.now() + e.minutos * 6e4))}, faltam ${tempo(e.minutos / 60)}` : ''}${e.camadas ? `${e.minutos > 0 ? '. ' : ''}Camada ${N(e.camada)} de ${N(e.camadas)}` : ''}`;
// Resume o que muda a estrutura do quadro. Se for igual, dá para trocar só os números, sem redesenhar a tela.
const chaveMaq = () => { const e = maquina.estado; return e ? [e.id, e.situacao, !!e.erro, morna(e), Date.now() - new Date(maquina.visto) > 3 * 6e4, !!e.bico, e.arq?.g, (e.ams || []).map((t) => [t.troca, t.usando]), vivos('vinculos').find((v) => v.id === e.id)?.pedidoId].join('|') : ''; };
let chaveVista = '';
function trocarNumeros() {
  const e = maquina.estado, q = $('.agora'); if (q) {
    const p = $('[data-n=pct]', q), de = valorDe(p); if (de !== e.pct) { contar(p, de, e.pct, (v) => `${N(v)}%`); if (parado.matches) p.textContent = `${N(e.pct)}%`; const k = camadasDe(e); if (k !== +q.dataset.k) { q.dataset.k = k; $('.peca', q).innerHTML = vasoDe(e, q.dataset.cor); } }
    $('[data-n=fim]', q).textContent = terminoEm(e);
  }
  if (e?.bico && e.mesa) for (const x of ['bico', 'mesa']) {
    const el = $(`.termo[data-q=${x}]`), t = e[x], k = quente(x, t); if (!el) continue; const n = $('[data-t]', el), de = valorDe(n);
    if (parado.matches) n.textContent = t.agora; else contar(n, de, t.agora, (v) => String(Math.round(v))); $('small', el).textContent = recadoCalor(x, t); $('.regua', el).hidden = !(t.meta > 0);
    el.style.setProperty('--c', corCalor(k)); el.style.setProperty('--k', k.toFixed(3)); el.style.setProperty('--f', t.meta > 0 ? Math.min(1, t.agora / t.meta).toFixed(3) : 0);
  }
}
const camadasDe = (e) => Math.max(1, Math.round((e.pct / 100) * 28)), vasoDe = (e, cor) => objeto('vaso', Array(camadasDe(e)).fill(cor), 28, { rotulo: `${N(e.pct)}% impresso` });
function vMaquina() {
  const e = maquina.estado, soltas = maquina.lista.filter((i) => i.situacao === 'terminou' && Date.now() - new Date(i.fim) < 7 * 864e5 && !db.vinculos.some((v) => v.id === i.id && !v.del && (!SOLTAS.includes(v.pedidoId) || v.g != null || i.arq?.g > 0))).slice(0, 3);
  const sol = soltas.length ? `<section class="bloco"><h2>Falta dizer o que é</h2>${soltas.map((i) => `<div class="solta"><p><b>${E(i.nome)}</b><br>Terminou em ${dataBR(iso(new Date(i.fim)))}, às ${hora(new Date(i.fim))}</p>${escolha(i.id)}</div>`).join('')}</section>` : '';
  if (!e) return sol;
  const mudo = Date.now() - new Date(maquina.visto) > 3 * 6e4, rod = ['imprimindo', 'pausada', 'preparando'].includes(e.situacao), ult = maquina.lista[0];
  if (mudo) return `<p class="faixa">Sem sinal da impressora desde ${dataBR(iso(new Date(maquina.visto)))}, às ${hora(new Date(maquina.visto))}. Confira se o computador de casa está ligado.</p>${sol}`;
  if (!rod) return `<section class="bloco"><h2>Impressora livre</h2><p>${ult?.situacao === 'parou' && Date.now() - new Date(ult.fim) < 864e5 ? `A última impressão, ${E(ult.nome)}, parou em ${N(ult.pct)}%. Confira a mesa antes de repetir.` : 'Dá para começar o próximo pedido da fila.'}</p>${morna(e) ? vCalor(e) : ''}</section>${sol}`;
  const v = vivos('vinculos').find((x) => x.id === e.id), o = v && achar('pedidos', v.pedidoId), usa = (e.ams || []).find((t) => t.usando && t.troca), cor = encaixado(usa)?.cor || achar('filamentos', o?.filId)?.cor || e.cor || '#2F6FDE';
  return `<section class="bloco agora" data-k="${camadasDe(e)}" data-cor="${E(cor)}"><div class="peca">${vasoDe(e, cor)}</div><div class="info"><h2>${{ imprimindo: 'Imprimindo agora', pausada: 'Impressão pausada', preparando: 'Preparando a impressão' }[e.situacao]}</h2><p class="preco" data-n="pct">${N(e.pct)}%</p><p><b>${E(e.nome || 'Sem nome')}</b></p>
    <p data-n="fim">${terminoEm(e)}</p>${e.situacao === 'pausada' || e.erro ? '<p class="ruim">A impressora pediu atenção. Veja a mensagem na tela dela.</p>' : ''}${encaixado(usa) ? `<p>Usando ${E(encaixado(usa).nome)}, da vaga ${usa.vaga}.</p>` : ''}${escolha(e.id)}${usa && !encaixado(usa) && vivos('filamentos').length ? escolhaRolo(usa) : ''}</div>${vCalor(e)}</section>${sol}`;
}
/* ---------- Avisos ---------- */
const VISTO = 'camada:avisos', lerVisto = () => { try { return localStorage.getItem(VISTO) || ''; } catch { return ''; } };
let avisos = [], novidade = null, avisosEm = 0, sitAvisos = null, rolosAvisados = '';
const novos = () => avisos.filter((a) => a.criado > lerVisto()).length;
const sino = () => (temNuvem() ? `<button class="sino" data-a="avisos" aria-label="Avisos${novos() ? `, ${novos()} ${novos() > 1 ? 'novos' : 'novo'}` : ''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5h4"/></svg>${novos() ? `<i>${Math.min(9, novos())}${novos() > 9 ? '+' : ''}</i>` : ''}</button>` : '');
async function buscarAvisos() {
  if (!temNuvem() || trancado() || document.hidden || Date.now() - avisosEm < 55e3) return; avisosEm = Date.now();
  const n = await lerNovidade(); if (n?.id) { if (novidade && novidade !== n.id) $('#nova').hidden = false; novidade ||= n.id; }
  try {
    const l = await lerAvisos(); if (n?.id && !l.some((a) => a.id === 'novidade-' + n.id)) l.push({ id: 'novidade-' + n.id, tipo: 'sistema', titulo: n.titulo, texto: n.texto, criado: n.data + 'T12:00:00+00:00' });
    avisos = l.sort((a, b) => b.criado.localeCompare(a.criado)); $$('.sino').forEach((x) => { x.outerHTML = sino(); });
    const baixos = vivos('filamentos').filter((f) => resta(f, vivos('pedidos'), maq()) < db.cfg.aviso).map((f) => `${f.id}-${f.g}`).join(); if (baixos && baixos !== rolosAvisados && nuvem.estado === 'ok') { rolosAvisados = baixos; const x = await conferirRolos(); if (x?.novos) avisosEm = 0; }
  } catch {}
}
const ha = (d) => { const m = Math.round((Date.now() - new Date(d)) / 6e4); return m < 1 ? 'agora' : m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : dataBR(iso(new Date(d))); };
function pintarAvisos() {
  const s = sitAvisos, cx = $('#av-cel'); if (!cx) return;
  cx.innerHTML = !s ? '<p class="nota">Verificando este aparelho</p>' : {
    desligado: () => '<p>Receba os avisos neste aparelho, mesmo com o painel fechado.</p><button type="button" class="b" data-a="ligarAvisos">Ativar notificações</button>',
    ligado: () => `<fieldset class="prefs"><legend>Neste aparelho, avisar quando</legend>${Object.entries(PREFS).map(([k, t]) => `<label class="marca"><input type="checkbox" data-pref="${k}" ${s.prefs?.[k] !== false ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset><button type="button" class="link" data-a="desligarAvisos">Desativar neste aparelho</button>`,
    bloqueado: () => '<p>As notificações estão bloqueadas neste navegador. Libere nas permissões do site e abra os avisos de novo.</p>',
    instalar: () => '<p>No iPhone, as notificações funcionam com o painel na tela de início. No Safari, toque em Compartilhar e em Adicionar à Tela de Início. Depois abra por lá e ative aqui.</p>',
    sem: () => '<p>Este navegador não recebe notificações. O histórico aparece aqui.</p>',
  }[s.modo]();
}
async function janelaAvisos() {
  const visto = lerVisto(); dlg.oninput = null; salvarJanela = () => {};
  dlg.innerHTML = `<div class="form janela-avisos"><div class="cab"><h2>Avisos</h2><button type="button" class="link" data-a="fechar">Fechar</button></div><div id="av-cel" class="avcel"></div>${avisos.length ? `<ul class="avisos">${avisos.map((a) => `<li class="${a.criado > visto ? 'novo' : ''}" data-tipo="${E(a.tipo)}"><b>${E(a.titulo)}</b><span>${E(a.texto)}</span><small>${a.id.startsWith('novidade-') ? dataBR(iso(new Date(a.criado))) : ha(a.criado)}</small></li>`).join('')}</ul>` : '<p class="nota">Nenhum aviso ainda.</p>'}</div>`;
  dlg.showModal(); try { localStorage.setItem(VISTO, avisos[0]?.criado || visto); } catch {} $$('.sino').forEach((x) => { x.outerHTML = sino(); });
  pintarAvisos(); sitAvisos = await situacao(); pintarAvisos();
}
function vHoje() {
  const c = db.cfg, ped = vivos('pedidos'), m = mes(ped, iso().slice(0, 7), c), n = 24, fr = c.meta > 0 ? Math.max(0, Math.min(1, m.fica / c.meta)) : 0;
  let k = Math.floor(fr * n); if (fr > 0 && !k) k = 1;
  const cores = camadas(m.lista.filter((o) => ficaParaEle(o) > 0).map((o) => ({ valor: ficaParaEle(o), cor: achar('filamentos', o.filId)?.cor || '#5E8A84' })), Math.max(k, 1)).slice(0, k);
  const nomeMes = new Date().toLocaleDateString('pt-BR', { month: 'long' }), abertos = ped.filter((o) => ACAO[o.status]);
  const ord = [...abertos].sort((a, b) => ({ Pronto: 0, Imprimindo: 1, 'Na fila': 2 }[a.status] - { Pronto: 0, Imprimindo: 1, 'Na fila': 2 }[b.status]) || (a.prazo || '9').localeCompare(b.prazo || '9'));
  const poucos = vivos('filamentos').filter((f) => resta(f, ped, maq()) < c.aviso), falta = c.meta - m.fica, devem = ped.filter((o) => ['Pronto', 'Entregue'].includes(o.status) && deve(o)).sort((a, b) => (a.entregueEm || '9').localeCompare(b.entregueEm || '9'));
  const horas = abertos.filter((o) => o.status !== 'Pronto').reduce((x, o) => x + o.horas * o.qtd, 0), atrasados = abertos.filter((o) => o.prazo && o.prazo < iso()).length;
  const hoje = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), kpi = (r, v, d, cl = '') => `<div><dt>${r}</dt><dd>${v}</dd><p class="${cl}">${d}</p></div>`;
  return `<div class="cab"><div><h1>Visão geral</h1><p>${hoje[0].toUpperCase() + hoje.slice(1)}</p></div><div class="acoes junto">${sino()}<button class="b" data-a="novoPedido">Novo pedido</button></div></div>
    ${ped.some((o) => o.ex) || vivos('pecas').some((o) => o.ex) ? `<p class="faixa">Você está vendo dados de exemplo. <button class="link" data-a="limparEx">Apagar exemplos</button></p>` : ''}
    ${!c.feito ? `<section class="bloco inicio"><div><h2>Configure seus custos</h2><p>Com o preço da impressora e do filamento, o painel calcula quanto cobrar em cada peça.</p></div><div class="acoes"><button class="b" data-a="ir" data-t="ajustes">Informar os custos</button>${window.PREVIA && !ped.length && !vivos('pecas').length ? '<button class="b vazado" data-a="exemplos">Ver com exemplos</button>' : ''}</div></section>` : ''}
    <dl class="kpis">${kpi(`Vendas em ${nomeMes}`, R(m.vendas), m.lista.length ? `${m.lista.length} ${m.lista.length > 1 ? 'pedidos entregues' : 'pedido entregue'}` : 'Nenhuma entrega ainda')}${kpi('Sobra para você', R(m.fica), 'Já sem custos e taxas', m.fica < 0 ? 'ruim' : '')}${kpi('Pedidos abertos', abertos.length, atrasados ? `${atrasados} ${atrasados > 1 ? 'atrasados' : 'atrasado'}` : 'Nenhum atrasado', atrasados ? 'ruim' : '')}${kpi('Impressão pendente', horas ? tempo(horas) : '0 h', horas ? 'Somando a fila' : 'Fila vazia')}</dl>
    <div class="painel"><div class="col">${vMaquina()}
    <section class="bloco"><h2>Próximos passos</h2>
    ${ord.length ? `<ul class="lista">${ord.slice(0, 5).map(linhaPedido).join('')}</ul>${ord.length > 5 ? `<button class="link" data-a="ir" data-t="pedidos">Ver os ${ord.length} pedidos abertos</button>` : ''}` : '<p>Nenhum pedido aberto. Quando alguém encomendar, registre aqui e acompanhe até a entrega.</p>'}</section></div>
    <div class="col"><section class="bloco meta"><div class="topo"><h2>Meta de ${nomeMes}</h2><b class="pct">${Math.round(fr * 100)}%</b></div>${objeto('capacete', cores, n, { rotulo: `Capacete impresso até ${Math.round(fr * 100)}% da meta` })}
    <p>${m.fica < 0 ? `Este mês está no prejuízo em ${R(-m.fica)}.` : fr >= 1 ? `Meta batida: ${R(m.fica)} de ${R(c.meta)}.` : `Faltam ${R(falta)} para chegar em ${R(c.meta)}.`}</p></section>
    ${devem.length ? `<section class="bloco"><div class="topo"><h2>A receber</h2><b class="pct">${R(devem.reduce((s, o) => s + deve(o), 0))}</b></div><ul class="lista simples">${devem.slice(0, 6).map((o) => `<li><button class="abrir" data-a="editarPedido" data-id="${o.id}"><span class="quem"><b>${E(o.cliente || 'Sem nome')}</b><span>${E(o.nome)}, ${o.status === 'Entregue' ? `entregue em ${dataBR(o.entregueEm || o.data)}` : 'pronto'}</span></span><span class="valor">${R(deve(o))}</span></button><button class="x" data-a="recebi" data-id="${o.id}" aria-label="Recebi de ${E(o.cliente || 'Sem nome')}">Recebi</button></li>`).join('')}</ul>${devem.length > 6 ? `<p class="nota">E mais ${devem.length - 6}.</p>` : ''}</section>` : ''}
    ${poucos.length ? `<section class="bloco"><h2>Comprar filamento</h2><ul class="lista simples">${poucos.map((f) => `<li><button class="abrir" data-a="ir" data-t="estoque"><i class="bola" style="background:${E(f.cor)}"></i><span class="quem"><b>${E(f.nome)}</b></span><span class="valor">${N(Math.max(0, resta(f, ped, maq())))} g</span></button></li>`).join('')}</ul></section>` : ''}</div></div>`;
}

/* ---------- Preço ---------- */
const inp = (id, r, v, un = '', extra = '', dica = '') => `<label class="campo"><span>${r}</span><span class="cx"><input id="${id}" inputmode="decimal" autocomplete="off" value="${campoN(v)}" ${extra}>${un ? `<em${un === 'R$' ? ' class="antes"' : ''}>${un}</em>` : ''}</span>${dica ? `<small>${dica}</small>` : ''}</label>`;
const NOVA = { nome: '', g: 0, h: 0, m: 0, qtd: 1, mesas: 1, manual: 10, extras: 0, cobrar: 0, lote: 1, junto: true, foto: null, arq: null };
let modo = 'nova', fonte = '', digitar = true, kitAberto = false, guardada = null; // guardada: o que já foi digitado na peça nova, ao olhar a lista
// Tudo que dá para vender: o catálogo e o que já saiu da impressora.
const fontes = () => { const c = vivos('pecas').sort((a, b) => a.nome.localeCompare(b.nome)); return [...impressas(maq(), vivos('pedidos')).filter((x) => !c.some((p) => mesmoNome(p.nome, x.nome) || (p.arq && mesmoNome(p.arq.nome, x.nome)))).map((x) => ({ manual: 10, extras: 0, ...x })), ...c]; };
function usarFonte(id) {
  const p = fontes().find((x) => x.id === id); if (!p) return pecaNova(); if (modo === 'nova') guardada = { calc, blob }; modo = 'lista'; fonte = id; catalogo = id.startsWith('i:') ? null : id; blob = null; digitar = !(p.g > 0);
  calc = { ...NOVA, nome: p.nome, g: p.g, h: p.h, m: p.m, qtd: p.qtd, mesas: p.mesas || 1, manual: p.manual, extras: p.extras, foto: p.foto, arq: p.arq };
}
function pecaNova(limpa) { if (modo === 'nova' && !limpa) return; calc = (!limpa && guardada?.calc) || { ...NOVA }; blob = (!limpa && guardada?.blob) || null; guardada = null; modo = 'nova'; fonte = ''; catalogo = null; digitar = true; kitAberto = false; }
const grupos = (l, s) => { const op = (x) => x.map((p) => `<option value="${E(p.id)}" ${p.id === s ? 'selected' : ''}>${E(p.nome)}</option>`).join(''), c = l.filter((p) => !p.id.startsWith('i:')), i = l.filter((p) => p.id.startsWith('i:')); return `${i.length ? `<optgroup label="Já impressas">${op(i)}</optgroup>` : ''}${c.length ? `<optgroup label="Guardadas">${op(c)}</optgroup>` : ''}`; };
const ficha = (g, h, mesas) => [`${N(g, 1)} g`, tempo(h), ...(mesas > 1 ? [`${mesas} mesas`] : [])].join(', ');
function vPreco() {
  const fs = fontes(), lista = modo === 'lista', kit = calc.mesas > 1 || kitAberto;
  return `<div class="cab"><div><h1>Preço</h1><p>Quanto cobrar, antes ou depois de imprimir.</p></div></div><div class="duas preco2"><section class="bloco calc" id="saida"></section>
  <section class="bloco form" id="fcalc">${fs.length ? `<div class="canais modos" role="group" aria-label="Qual peça"><button type="button" data-a="modo" data-m="nova" aria-pressed="${!lista}">Peça nova</button><button type="button" data-a="modo" data-m="lista" aria-pressed="${lista}">Já fiz antes</button></div>` : ''}
    ${lista ? `<label class="campo largo"><span>Qual peça?</span><span class="cx"><select id="c-peca">${grupos(fs, fonte)}</select></span></label>` : ''}
    <p class="ficha largo" ${digitar ? 'hidden' : ''}><span>${ficha(calc.g, calc.h + calc.m / 60, calc.mesas)}</span><button type="button" class="link" data-a="corrigirPeca">Corrigir</button></p>
    <div class="dig largo form" ${digitar ? '' : 'hidden'}><label class="campo largo"><span>Nome da peça</span><span class="cx"><input id="c-nome" value="${E(calc.nome)}" placeholder="Ex.: suporte de celular" maxlength="60"></span></label>
    ${inp('c-g', kit ? 'Peso de todas as mesas' : 'Peso da impressão', calc.g || '', 'g', 'placeholder="0"')}<div class="campo"><span id="r-tempo">${kit ? 'Tempo de todas as mesas' : 'Tempo de impressão'}</span><div class="par"><span class="cx"><input id="c-h" aria-label="Horas" inputmode="numeric" value="${campoN(calc.h || '')}" placeholder="0"><em>h</em></span><span class="cx"><input id="c-m" aria-label="Minutos" inputmode="numeric" value="${campoN(calc.m || '')}" placeholder="0"><em>min</em></span></div></div>
    <div class="arq largo">${calc.foto ? `<img src="${E(calc.foto)}" alt="">` : ''}<div><p class="nota">${calc.arq ? E(calc.arq.nome) : 'O app da Bambu mostra o peso e o tempo antes de imprimir.'}</p><label class="link">${calc.arq ? 'Trocar arquivo' : 'Ou abra o arquivo do Bambu Studio'}<input type="file" id="c-arq" accept=".3mf" hidden></label></div></div>
    <label class="marca largo"><input type="checkbox" id="c-kit" ${kit ? 'checked' : ''}><span>É um kit impresso em várias mesas</span></label>
    <div class="largo form dig" ${kit ? '' : 'hidden'}>${inp('c-mesas', 'Quantas mesas?', calc.mesas || 1)}<p class="nota largo">Some o peso e o tempo de todas as mesas nos campos de cima.</p></div></div>
    ${inp('c-lote', kit ? 'Quantos kits?' : 'Quantas o cliente quer?', calc.lote)}<label class="marca" id="l-junto"><input type="checkbox" id="c-junto" ${calc.junto ? 'checked' : ''}><span>Vai tudo em um pacote só</span></label>
    <details class="mais largo" ${maisAberto ? 'open' : ''}><summary>Mais opções</summary><div class="form">${inp('c-qtd', kit ? 'Kits que saem no total' : 'Peças por impressão', calc.qtd)}${inp('c-manual', 'Trabalho manual por peça', calc.manual, 'min')}${inp('c-extras', 'Extras por peça', calc.extras || '', 'R$', 'placeholder="argola, ímã"')}${inp('c-cobrar', 'Testar outro preço', calc.cobrar || '', 'R$', 'placeholder="opcional"')}
    <div class="acoes largo"><button class="b vazado menor" data-a="salvarPeca">${catalogo ? 'Salvar peça' : 'Guardar peça'}</button></div></div></details></section></div>
  ${vivos('pecas').length ? `<section class="bloco"><h2>Peças guardadas</h2><ul class="lista simples cat">${vivos('pecas').sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => `<li><button class="abrir" data-a="abrirPeca" data-id="${p.id}">${p.foto ? `<img src="${E(p.foto)}" alt="">` : ''}<span class="quem"><b>${E(p.nome)}</b><span>${N(p.g / Math.max(1, p.qtd), 1)} g e ${tempo((p.h + p.m / 60) / Math.max(1, p.qtd))} por ${p.mesas > 1 ? 'kit' : 'peça'}</span></span><span class="valor">${R(preco(custo(p, db.cfg).total, db.cfg.canais[0], db.cfg.margem) || 0)}<small>${E(db.cfg.canais[0].nome.toLowerCase())}</small></span></button>${p.arq ? `<button class="x" data-a="baixarArq" data-id="${p.id}" aria-label="Baixar o arquivo de ${E(p.nome)}">Arquivo</button>` : ''}<button class="x" data-a="apagar" data-k="pecas" data-id="${p.id}" aria-label="Apagar ${E(p.nome)}">Apagar</button></li>`).join('')}</ul></section>` : ''}`;
}
let maisAberto = false; document.addEventListener('toggle', (e) => { if (e.target.matches?.('#fcalc .mais')) maisAberto = e.target.open; }, true);
const alertaPeso = (g, q, acao) => { const t = pesoEstranho(g, q); return t === 'kit' ? `<div class="alerta"><p>${q} de ${N(g)} g dá ${N((g * q) / 1000, 1)} kg de filamento. Se ${N(g)} g é o peso de tudo junto, é um kit só.</p><button type="button" class="b menor vazado" data-a="${acao}">É 1 kit em ${q} mesas</button></div>` : t ? `<div class="alerta"><p>${N(g)} g passa de um rolo inteiro. Confira o peso.</p></div>` : ''; };
function saida(primeira) {
  const alvo = $('#saida'); if (!alvo) return;
  const c = db.cfg, k = c.canais[canal], n = Math.max(1, Math.round(calc.lote)), cu = custo(calc, c, n, calc.junto), sug = preco(cu.total, k, c.margem), p = calc.cobrar || sug;
  $('#l-junto').hidden = n < 2;
  if (!(calc.g > 0) || !(calc.h + calc.m > 0)) { alvo.innerHTML = `<div class="vazio">${objeto('vaso', [], 28, { rotulo: 'Peça ainda sem dados' })}<p>Informe o peso e o tempo da impressão. O preço aparece aqui na hora.</p></div>`; return; }
  if (!p) { alvo.innerHTML = '<p>A taxa e a margem somadas passam de 100%. Reduza a margem nos ajustes.</p>'; return; }
  const tx = taxa(p, k), lu = p - tx - cu.total, partes = [...PARTES.map(([id, nome, cor]) => ({ nome, cor, valor: cu[id] })), { nome: `Taxa ${k.nome}`, cor: COR.taxa, valor: tx }, { nome: 'Lucro', cor: COR.lucro, valor: lu }];
  alvo.innerHTML = `<div class="canais" role="group" aria-label="Onde vai vender">${c.canais.map((x, i) => `<button data-a="canal" data-i="${i}" aria-pressed="${i === canal}">${E(x.nome)}</button>`).join('')}</div>
    <div class="peca ${primeira ? 'anima' : ''}">${objeto('vaso', camadas(partes, 28), 28, { rotulo: 'Peça dividida em camadas, uma cor para cada custo' })}</div>
    <div class="dito" aria-live="polite"><p>${calc.cobrar ? 'Cobrando' : 'Cobre'}${n > 1 ? ` por ${N(n)} peças` : ''}</p><p class="preco${p * n >= 100 ? ' longo' : ''}">${R(p * n)}</p>${n > 1 ? `<p class="cada">${R(p)} cada</p>` : ''}<p class="${lu < -.004 ? 'ruim' : ''}">${lu < -.004 ? `Prejuízo de ${R(-lu * n)}` : `Ficam ${R((lu + cu.maoObra) * n)} para você`}</p><p class="nota">${calc.cobrar ? `Sugerido: ${R(sug)}${n > 1 ? ' cada' : ''}. ` : ''}Abaixo de ${R(preco(cu.total, k, 0, false))}${n > 1 ? ' cada' : ''} dá prejuízo.</p>${n * calc.mesas > 1 ? `<p class="nota">${N(Math.ceil(n / Math.max(1, calc.qtd)) * calc.mesas)} ${Math.ceil(n / Math.max(1, calc.qtd)) * calc.mesas > 1 ? 'impressões' : 'impressão'}, cerca de ${tempo(cu.horas * n)} e ${N(cu.gramas * n)} g de filamento.</p>` : ''}</div>
    ${alertaPeso(calc.g / Math.max(1, calc.qtd), n, 'loteKit')}<div class="acoes criar"><button class="b" data-a="pedirCalc">Criar pedido</button>${temNuvem() ? '<button type="button" class="b vazado menor" data-a="levarCatalogo">Colocar no catálogo</button>' : ''}</div>
    <ul class="legenda">${partes.filter((x) => x.valor > .004).reverse().map((x) => `<li><i style="background:${x.cor}"></i>${E(x.nome)}<b>${R(x.valor * n)}</b></li>`).join('')}</ul>`;
}
function lerCalc() { for (const k of ['g', 'h', 'm', 'qtd', 'mesas', 'manual', 'extras', 'cobrar', 'lote']) calc[k] = Math.max(0, lerNumero($(`#c-${k}`).value)); calc.nome = $('#c-nome').value.trim(); calc.junto = $('#c-junto').checked; calc.mesas = Math.max(1, Math.round(calc.mesas)); const kit = calc.mesas > 1 || kitAberto, rot = (q, t) => { $(q).textContent = t; }; rot('label:has(#c-qtd)>span', kit ? 'Kits que saem no total' : 'Peças por impressão'); rot('label:has(#c-g)>span', kit ? 'Peso de todas as mesas' : 'Peso da impressão'); rot('#r-tempo', kit ? 'Tempo de todas as mesas' : 'Tempo de impressão'); }

/* ---------- Pedidos ---------- */
// Impressões feitas para vender depois, juntas por nome. Kit só conta quando todas as mesas saíram.
function prontas() {
  const g = new Map(), fs = fontes();
  for (const v of vivos('vinculos').filter((x) => x.pedidoId === 'estoque')) { const i = maquina.lista.find((x) => x.id === v.id); if (i?.situacao !== 'terminou') continue; const f = fs.find((x) => mesmoNome(x.nome, i.nome)), k = f?.nome || i.nome; if (!g.has(k)) g.set(k, { nome: k, f: f || { nome: k, g: 0, h: 0, m: 0, qtd: 1, mesas: 1 }, ids: [] }); g.get(k).ids.push(i.id); }
  return [...g.values()].map((x) => ({ ...x, mesas: x.f.mesas || 1, n: Math.floor(x.ids.length / (x.f.mesas || 1)) * Math.max(1, n0(x.f.qtd)) }));
}
function pedidoDaImpressora(im) {
  const f = fontes().find((x) => mesmoNome(x.nome, im.nome)) || { nome: String(im.nome || '').replace(/(\.gcode)?\.3mf$/i, ''), g: im.arq?.g || 0, h: im.arq?.h || 0, m: 0, qtd: 1, mesas: 1 };
  janelaPedido({ nome: f.nome }, { manual: 10, extras: 0, ...f, lote: 1, junto: true }, { ids: [im.id], status: 'Imprimindo' }); // passa para Pronto sozinho quando tudo saiu
}
function vPedidos() {
  const p = vivos('pedidos').sort((a, b) => (a.prazo || '9').localeCompare(b.prazo || '9')), g = (s) => p.filter((o) => o.status === s);
  const ent = g('Entregue').sort((a, b) => (b.entregueEm || '').localeCompare(a.entregueEm || '')), horas = [...g('Na fila'), ...g('Imprimindo')].reduce((s, o) => s + o.horas * o.qtd, 0);
  const sec = (t, l) => (l.length ? `<section class="bloco"><h2>${t}</h2><ul class="lista">${l.map(linhaPedido).join('')}</ul></section>` : '');
  return `<div class="cab"><div><h1>Pedidos</h1><p>${horas ? `${tempo(horas)} de impressão pela frente` : 'Nada na fila de impressão'}</p></div><button class="b" data-a="novoPedido">Novo pedido</button></div>
    ${prontas().length ? `<section class="bloco"><h2>Prontas para vender</h2><ul class="lista simples">${prontas().map((x) => `<li><span class="abrir"><span class="quem"><b>${E(x.nome)}</b><span>${x.n ? `${x.n} ${x.n > 1 ? 'prontas' : 'pronta'}` : `${x.ids.length} de ${x.mesas} mesas prontas`}</span></span></span>${x.n ? `<button class="b menor vazado" data-a="vendi" data-n="${E(x.nome)}">Vendi</button>` : ''}</li>`).join('')}</ul></section>` : ''}
    ${p.length ? `<div class="quadro">${[['Na fila', 'Na fila'], ['Imprimindo', 'Imprimindo'], ['Pronto', 'Prontos para entregar']].map(([k, t]) => `<section class="bloco"><div class="topo"><h2>${t}</h2><span class="conta">${g(k).length}</span></div>${g(k).length ? `<ul class="lista">${g(k).map(linhaPedido).join('')}</ul>` : '<p class="nota">Nada aqui.</p>'}</section>`).join('')}</div>${sec('Entregues', todos ? ent : ent.slice(0, 5))}${ent.length > 5 && !todos ? '<button class="link" data-a="todos">Ver todos os entregues</button>' : ''}` : '<section class="bloco"><p>Nenhum pedido ainda. Toque em Novo pedido para registrar o primeiro.</p></section>'}`;
}
/* ---------- Catálogo público ---------- */
let vit = null, vitErro = false, vitLendo = false; // vit: { loja, itens } como está na nuvem
async function buscarVitrine() {
  if (vitLendo || !temNuvem() || !logado()) return; vitLendo = true; const antes = JSON.stringify(vit);
  try { vit = await lerVitrine(); if (!vit.loja) vit.loja = await criarLoja({ slug: 'willabprint', nome: 'Willab Print', instagram: 'willabprint' }); vitErro = false; } catch { vitErro = true; }
  vitLendo = false; if (tela === 'catalogo' && !dlg.open && (vitErro || antes !== JSON.stringify(vit))) mostrar();
}
function vCatalogo() {
  const cab = (b = '') => `<div class="cab"><div><h1>Catálogo</h1><p>O que aparece para quem vem do Instagram.</p></div>${b}</div>`;
  if (!temNuvem()) return `${cab()}<section class="bloco"><p>O catálogo precisa da nuvem ligada.</p></section>`;
  if (!vit) return `${cab()}<section class="bloco"><p>${vitErro ? 'Sem conexão. O catálogo fica na nuvem, tente de novo quando a internet voltar.' : 'Carregando o catálogo.'}</p>${vitErro ? '<button class="b vazado menor" data-a="relerVitrine">Tentar de novo</button>' : ''}</section>`;
  const { loja, itens } = vit, no = itens.filter((x) => x.publicado).length;
  return `${cab('<button class="b" data-a="novoItem">Nova peça</button>')}
  <section class="bloco endereco"><div><h2>${loja.aberta ? `${no ? `${no} ${no > 1 ? 'peças' : 'peça'} no ar` : 'Nenhuma peça no ar ainda'}` : 'Página fechada'}</h2><p class="url">${ENDERECO}</p><p class="nota">${loja.whatsapp ? `Pedidos chegam no WhatsApp ${E(loja.whatsapp.replace(/^55(\d\d)(\d+)(\d{4})$/, '$1 $2-$3'))}.` : 'Sem WhatsApp cadastrado, os pedidos vão para o direct do Instagram.'}</p></div>
    <div class="acoes"><button class="b menor" data-a="copiarLink">Copiar link</button><a class="b menor vazado" href="/catalogo" target="_blank" rel="noopener">Ver página</a><button class="b menor vazado" data-a="dadosLoja">${loja.whatsapp ? 'Dados da página' : 'Cadastrar WhatsApp'}</button></div></section>
  ${itens.length ? `<section class="bloco"><ul class="lista simples itens">${itens.map((x, i) => `<li><button class="abrir" data-a="editarItem" data-id="${x.id}">${x.fotos[0] ? `<img src="${E(foto(x.fotos[0], true))}" alt="" loading="lazy">` : '<span class="semfoto" aria-hidden="true"></span>'}<span class="quem"><b>${E(x.nome)}</b><span>${x.preco ? R(x.preco) : 'Sob consulta'}${x.categoria ? `, ${E(x.categoria)}` : ''}</span><span class="${x.publicado ? 'noar' : 'rasc'}">${x.publicado ? 'No ar' : 'Rascunho'}</span></span></button><span class="mover"><button data-a="moverItem" data-id="${x.id}" data-d="-1" aria-label="Subir ${E(x.nome)}" ${i ? '' : 'disabled'}><svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg></button><button data-a="moverItem" data-id="${x.id}" data-d="1" aria-label="Descer ${E(x.nome)}" ${i < itens.length - 1 ? '' : 'disabled'}><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button></span></li>`).join('')}</ul></section>` : `<section class="bloco"><h2>Comece pela primeira peça</h2><p>Uma foto boa, o nome e o preço já bastam. Você pode deixar como rascunho e publicar depois.</p><button class="b" data-a="novoItem">Cadastrar peça</button></section>`}`;
}
function janelaLoja() {
  const l = vit.loja;
  janela('Dados da página', `<label class="campo largo"><span>WhatsApp para pedidos</span><span class="cx"><input id="l-zap" type="tel" value="${E(l.whatsapp.replace(/^55/, ''))}" placeholder="47 99999-0000"></span><small>Aparece para todo mundo. Em branco, os pedidos vão para o direct.</small></label>
    <label class="campo largo"><span>Frase de apresentação</span><span class="cx"><input id="l-frase" maxlength="160" value="${E(l.frase)}"></span></label>
    <label class="campo largo"><span>Instagram</span><span class="cx"><em class="antes">@</em><input id="l-insta" maxlength="30" autocapitalize="off" autocomplete="off" spellcheck="false" value="${E(l.instagram)}"></span></label>
    <label class="marca largo"><input type="checkbox" id="l-aberta" ${l.aberta ? 'checked' : ''}><span>Página aberta para visitantes</span></label>`, 'Salvar');
  salvarJanela = async () => {
    const t = $('#l-zap').value.trim(), whatsapp = telefone(t), instagram = $('#l-insta').value.trim().replace(/^@/, ''); if (t && !whatsapp) { $('#l-zap').focus(); return 'Informe o número com DDD, como 47 99999-0000.'; } if (!/^[A-Za-z0-9._]*$/.test(instagram)) return 'O Instagram aceita só letras, números, ponto e sublinhado.';
    try { vit.loja = await salvarLoja(l.slug, { whatsapp, instagram, frase: $('#l-frase').value.trim(), aberta: $('#l-aberta').checked }); toast('Página atualizada'); } catch { return 'Não deu para salvar. Confira a internet.'; }
  };
}
const coresDoRolo = () => { const v = new Map(); for (const f of vivos('filamentos')) { const n = f.nome.replace(/^(elegoo|bambu( lab)?)\s+/i, '').replace(/^(pla|petg|abs|tpu)\+?\s+/i, '').toLowerCase().replace(/^./, (c) => c.toUpperCase()); if (!v.has(n)) v.set(n, { nome: n.slice(0, 24), cor: f.cor }); } return [...v.values()]; };
function janelaItem(x) {
  const novo = !x.id, cores = [...(x.cores || []), ...coresDoRolo().filter((c) => !(x.cores || []).some((y) => y.nome === c.nome))], tipos = [...new Set(vit.itens.map((y) => y.categoria).filter(Boolean))];
  let fotos = (x.fotos || []).map((f) => ({ f, url: foto(f, true) })), lendo = 0;
  janela(novo ? 'Nova peça no catálogo' : 'Peça do catálogo', `<div class="largo campo"><span>Fotos</span><div class="fots" id="i-fotos"></div><small>Até 6. A primeira é a capa: use luz de janela e fundo liso.</small></div>
    <label class="campo largo"><span>Nome</span><span class="cx"><input id="i-nome" maxlength="60" value="${E(x.nome)}" placeholder="Ex.: suporte para papel toalha"></span></label>
    ${inp('i-preco', 'Preço', x.preco ? Number(x.preco).toFixed(2) : '', 'R$', 'placeholder="sob consulta"')}<label class="campo"><span>Tipo</span><span class="cx"><input id="i-tipo" list="i-tipos" maxlength="30" value="${E(x.categoria)}" placeholder="Ex.: cozinha"></span><datalist id="i-tipos">${tipos.map((t) => `<option value="${E(t)}">`).join('')}</datalist></label>
    <label class="campo largo"><span>Descrição</span><span class="cx"><textarea id="i-desc" rows="3" maxlength="600" placeholder="Para que serve e o que vem junto">${E(x.descricao)}</textarea></span></label>
    <label class="campo largo"><span>Tamanho</span><span class="cx"><input id="i-tam" maxlength="60" value="${E(x.tamanho)}" placeholder="Ex.: 12 x 8 x 5 cm"></span></label>
    ${cores.length ? `<fieldset class="largo taxas cors"><legend>Cores que o cliente pode escolher</legend>${cores.map((c, i) => `<label><input type="checkbox" data-cor="${i}" ${(x.cores || []).some((y) => y.nome === c.nome) ? 'checked' : ''}><span><i style="background:${E(c.cor)}"></i>${E(c.nome)}</span></label>`).join('')}</fieldset>` : ''}
    <label class="marca largo"><input type="checkbox" id="i-pronta" ${x.pronta ? 'checked' : ''}><span>Pronta entrega</span></label>
    <label class="marca largo"><input type="checkbox" id="i-pode" ${x.pode_vender ? 'checked' : ''}><span>Posso vender esta peça: o modelo é meu ou a licença permite uso comercial</span></label>
    <label class="marca largo"><input type="checkbox" id="i-pub" ${x.publicado ? 'checked' : ''}><span>Mostrar no catálogo</span></label>`, 'Salvar peça', novo ? '' : '<button type="button" class="b vazado" data-a="venderItem">Criar pedido</button><button type="button" class="link" data-a="apagarItem">Apagar peça</button>');
  dlg.dataset.item = x.id || '';
  const pintar = () => { $('#i-fotos').innerHTML = fotos.map((f, i) => `<div><img src="${E(f.url)}" alt="Foto ${i + 1}">${i ? `<button type="button" class="capa1" data-i="${i}" data-q="capa">Usar de capa</button>` : '<span class="capa1">Capa</span>'}<button type="button" class="tira" data-i="${i}" data-q="tirar" aria-label="Tirar a foto ${i + 1}">×</button></div>`).join('') + (lendo ? '<div class="mais1">Abrindo</div>' : fotos.length < 6 ? '<label class="mais1">Adicionar<input type="file" id="i-arq" accept="image/*" multiple></label>' : ''); }; pintar();
  $('#i-fotos').onclick = (e) => { const b = e.target.closest('[data-q]'); if (!b) return; const [f] = fotos.splice(+b.dataset.i, 1); if (b.dataset.q === 'capa') fotos.unshift(f); pintar(); };
  $('#i-fotos').onchange = async (e) => {
    const l = [...e.target.files].slice(0, 6 - fotos.length); if (!l.length) return; lendo = 1; pintar(); let ruim = 0;
    for (const a of l) try { fotos.push(await prepararFoto(a)); } catch { ruim++; } lendo = 0; if (!$('#i-fotos')) return; pintar(); if (ruim) $('#j-erro').textContent = 'Não consegui abrir uma das fotos. Use JPG ou PNG.';
  };
  dlg.oninput = null;
  salvarJanela = async () => {
    const v = (k) => $('#i-' + k), preco = lerNumero(v('preco').value), d = { nome: v('nome').value.trim(), preco: preco > 0 ? Math.round(preco * 100) / 100 : null, categoria: v('tipo').value.trim(), descricao: v('desc').value.trim(), tamanho: v('tam').value.trim(), cores: $$('[data-cor]:checked').map((c) => cores[+c.dataset.cor]), pronta: v('pronta').checked, pode_vender: v('pode').checked, publicado: v('pub').checked };
    if (lendo) return 'Espere a foto terminar de abrir.'; if (!d.nome) { v('nome').focus(); return 'Dê um nome à peça.'; }
    if (d.publicado && !fotos.length) return 'Coloque pelo menos uma foto para mostrar no catálogo.';
    if (d.publicado && !d.pode_vender) { v('pode').focus(); return 'Para mostrar no catálogo, confirme que vocês podem vender esta peça. Se não souber, deixe como rascunho.'; }
    const igual = tipos.find((t) => t.toLowerCase() === d.categoria.toLowerCase()); if (igual) d.categoria = igual;
    const b = $('#janela .acoes .b'), subiu = []; b.disabled = true; b.textContent = 'Salvando';
    try {
      for (const f of fotos) if (!f.f) { f.f = await enviarFoto(vit.loja.slug, f); subiu.push(f.f); }
      const r = await salvarItem({ ...d, fotos: fotos.map((f) => f.f), ...(novo ? { loja: vit.loja.slug, ordem: Math.min(0, ...vit.itens.map((y) => y.ordem)) - 1 } : { id: x.id }) });
      vit.itens = novo ? [r, ...vit.itens] : vit.itens.map((y) => (y.id === r.id ? r : y)); apagarFotos((x.fotos || []).filter((f) => !r.fotos.includes(f))); toast(r.publicado ? 'Peça no ar' : 'Rascunho salvo');
    } catch { b.disabled = false; b.textContent = 'Salvar peça'; return 'Não deu para salvar. Confira a internet e toque de novo.'; }
  };
}
/* ---------- Estoque ---------- */
function vEstoque() {
  const ped = vivos('pedidos'), f = vivos('filamentos');
  return `<div class="cab"><div><h1>Filamentos</h1><p>O que é impresso desconta do rolo que está na impressora.</p></div><button class="b" data-a="novoFil">Novo filamento</button></div>
  ${f.length ? `<ul class="estante">${f.map((x) => { const r = resta(x, ped, maq()), b = r < db.cfg.aviso; return `<li><button data-a="editarFil" data-id="${x.id}">${carretel(E(x.cor), r / Math.max(1000, x.ultimo || 1000))}<b>${E(x.nome)}</b><span class="${b ? 'ruim' : ''}">${N(Math.max(0, r))} g${b ? ', comprar' : ''}</span></button><button class="b menor vazado" data-a="comprar" data-id="${x.id}">Comprei mais</button></li>`; }).join('')}</ul>` : '<section class="bloco"><p>Cadastre o primeiro rolo para o site avisar quando estiver acabando.</p></section>'}
  ${maquina.estado?.ams?.length ? `<section class="bloco"><h2>Encaixados na impressora</h2>${f.length && maquina.estado.ams.some((t) => t.troca) ? '<p class="nota">Diga qual rolo está em cada vaga. Vale até alguém trocar o rolo.</p>' : ''}<ul class="ams">${maquina.estado.ams.map((t) => `<li><i class="bola" style="background:${E(encaixado(t)?.cor || t.cor || 'transparent')}"></i><span><b>${t.vaga}${t.usando ? ', em uso' : ''}</b><br>${rolo(t)}${t.resta >= 0 ? `, cerca de ${N(t.resta)}%` : ''}</span>${t.troca && f.length ? escolhaRolo(t) : ''}</li>`).join('')}</ul>${semTipo(maquina.estado.ams)}</section>` : ''}`;
}
/* ---------- Ajustes ---------- */
const olho = (alvo) => `<button type="button" class="olho" data-a="verSenha" data-alvo="${alvo}" aria-label="Mostrar senha" aria-pressed="false" title="Mostrar senha"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path class="risco" d="M4 20 20 4"/></svg></button>`;
const campoSenha = (id, r, auto, dica = '') => `<label class="campo largo" for="${id}"><span>${r}</span><span class="cx"><input type="password" id="${id}" autocomplete="${auto}" required>${olho(id)}</span>${dica ? `<small>${dica}</small>` : ''}</label>`;
let rascunho = {}; // ajustes digitados e ainda não salvos
let venda = 50, aba = 'custos';
const ABAS = [['custos', 'Custos'], ['taxas', 'Taxas'], ['impressora', 'Impressora'], ['conta', 'Conta']];
/* A impressora chega ao painel pelo agente, que roda no PC de casa. */
let agente = null, perm = '', procurando = false, tentou = false, atualizando = false;
const quando = (d) => `${dataBR(iso(new Date(d)))}, às ${hora(new Date(d))}`;
function vImpressora() {
  if (!temNuvem()) return '<section class="bloco"><h2>Impressora</h2><p>Para ligar a impressora, o painel precisa estar com a conta na nuvem.</p></section>';
  const e = maquina.estado, viva = e && Date.now() - new Date(maquina.visto) < 3 * 6e4, sit = { imprimindo: `Imprimindo ${E(e?.nome || '')}, ${N(e?.pct)}%`, pausada: 'Impressão pausada', preparando: 'Preparando a impressão' };
  const situacao = `<section class="bloco"><div class="topo"><h2>Situação</h2><span class="sinal ${viva ? 'on' : e ? 'off' : ''}">${viva ? 'Conectada' : e ? 'Sem sinal' : 'Não configurada'}</span></div><p>${viva ? `${sit[e.situacao] || 'Livre para o próximo pedido'}.` : e ? `Última leitura em ${quando(maquina.visto)}. Confira se a impressora e o computador de casa estão ligados.` : 'Quando estiver ligada, o painel mostra a impressão ao vivo, avisa o que ficou pronto e desconta o filamento usado.'}</p>
    ${viva && e.ams?.some((t) => t.tipo || t.tem) ? `<ul class="ams">${e.ams.map((t) => `<li><i class="bola" style="background:${E(t.cor || 'transparent')}"></i><span><b>${t.vaga}</b><br>${rolo(t)}</span></li>`).join('')}</ul>${semTipo(e.ams)}` : ''}</section>`;
  const cx = (t, corpo, b = '') => `<section class="bloco"><h2>${t}</h2>${corpo}${b ? `<div class="acoes">${b}</div>` : ''}</section>`, baixarB = '<a class="b" href="/baixar/AgenteImpressora.exe" download>Baixar o agente</a>';
  let este;
  if (!noPC()) este = cx('Ligar a impressora', '<p>Abra esta tela no computador com Windows que fica em casa, na mesma rede da impressora. A configuração é feita nele, uma vez só.</p>');
  else if (!agente) este = `<section class="bloco"><h2>Agente neste computador</h2><p>É um programa pequeno que lê a impressora pela rede de casa e avisa o painel. Ele não comanda a impressora.</p><ol class="passos"><li>Baixe e abra o agente. Se o Windows mostrar um aviso azul, toque em Mais informações e em Executar assim mesmo.</li><li>Se o Windows perguntar sobre a rede, permita em redes privadas.</li><li>Toque em Procurar agente. Se o navegador pedir acesso a este dispositivo, permita.</li></ol>
    ${perm === 'denied' ? '<p class="ruim">O navegador está bloqueando o acesso ao agente. Toque no ícone ao lado do endereço do site, libere o acesso a apps neste dispositivo e recarregue a página.</p>' : tentou && !procurando ? '<p class="ruim" role="alert">Não encontrei o agente. Abra o arquivo baixado e tente de novo.</p>' : ''}<div class="acoes">${baixarB}<button type="button" class="b vazado" data-a="procurarAgente" ${procurando ? 'disabled' : ''}>${procurando ? 'Procurando' : 'Procurar agente'}</button></div></section>`;
  else if (!agente.configurado) este = cx('Agente encontrado', `<p>${agente.achadas.length ? `Achei ${agente.achadas.length > 1 ? `${agente.achadas.length} impressoras` : `a ${E(nomeImp(agente.achadas[0]))}`} na rede. Falta só o código de acesso dela.` : 'Procurando a impressora na rede. Ela precisa estar ligada e no mesmo Wi-Fi. Se demorar, dá para informar o IP.'}</p>`, '<button type="button" class="b" data-a="ligarImpressora">Conectar impressora</button>');
  else {
    const er = { rede: 'O agente não alcança a impressora. Veja se ela está ligada e no mesmo Wi-Fi.', codigo: 'A impressora recusou o código de acesso. Ele pode ter sido trocado na tela dela.', serie: 'A impressora respondeu, mas não mandou os dados. Confira o número de série.', conta: 'O agente perdeu o acesso à conta, o que acontece quando a senha muda.' }[agente.erro];
    este = cx('Agente neste computador', `<p>${agente.conectado ? 'Ligado à impressora' : 'Configurado'}, no endereço ${E(agente.ip)}. Ele abre junto com o Windows.</p>${er ? `<p class="ruim">${er}</p>` : ''}${agente.versao >= VERSAO ? '' : agente.versao < 3 ? '<p>Baixe e abra a versão nova só mais esta vez. A configuração continua, e depois ele se atualiza sozinho.</p>' : `<p>${atualizando ? 'Atualizando o agente. Leva menos de um minuto.' : 'Tem uma versão nova do agente. Ele se atualiza sozinho quando a impressora estiver livre.'}</p>`}`, `${agente.versao >= VERSAO ? '' : agente.versao < 3 ? baixarB : `<button type="button" class="b" data-a="atualizarAgente" ${atualizando ? 'disabled' : ''}>Atualizar agora</button>`}<button type="button" class="b vazado" data-a="ligarImpressora">${agente.erro ? 'Conectar de novo' : 'Trocar impressora ou código'}</button><button type="button" class="link" data-a="removerAgente">Remover deste computador</button>`);
  }
  return `<div class="dois">${situacao}${este}</div>`;
}
const nomeImp = (x) => [x.modelo, x.nome && x.nome !== x.modelo ? x.nome : ''].filter(Boolean).join(', ') || 'impressora';
let vistaImp = ''; function pintarImpressora() { const p = $('#p-impressora'); if (!p || p.hidden) return; const h = vImpressora(); if (h === vistaImp && p.innerHTML) return; const foco = document.activeElement?.closest?.('#p-impressora') && document.activeElement.dataset.a; vistaImp = h; p.innerHTML = h; if (foco) $(`#p-impressora [data-a=${foco}]`)?.focus(); }
async function verAgente(forcar) {
  if (tela !== 'ajustes' || aba !== 'impressora' || !temNuvem() || !logado() || !noPC() || (procurando && !forcar)) return;
  perm = await permissao(); if (perm === 'granted' || forcar || agente) agente = await lerAgente(forcar ? 20000 : 2500); if (!dlg.open) pintarImpressora(); else dlg.dispatchEvent(new Event('agente'));
}
const nomeFixo = (x) => (x.nome === 'Mercado Livre' ? 'Envio' : 'Taxa fixa');
const faixaTxt = (x, j) => { const f = x.faixas[j], de = j ? x.faixas[j - 1].ate + .01 : 0; return x.faixas.length === 1 ? 'Qualquer preço' : f.ate == null ? `A partir de ${R(de)}` : j ? `${R(de)} a ${R(f.ate)}` : `Até ${R(f.ate)}`; };
function vAjustes() {
  const c = db.cfg, linha = ([k, r, u, d]) => `<label class="linha"><span><b>${r}</b><small>${d}</small></span><span class="cx">${u === 'R$' ? '<em class="antes">R$</em>' : ''}<input id="a-${k}" inputmode="decimal" autocomplete="off" value="${campoN(c[k])}">${u === 'R$' ? '' : `<em>${u}</em>`}</span></label>`;
  const cartao = (t, l) => `<section class="bloco"><h2>${t}</h2><div class="linhas">${l.map(linha).join('')}</div></section>`, painel = (id, corpo) => `<div class="aba" id="p-${id}" role="tabpanel" aria-labelledby="b-${id}" ${aba === id ? '' : 'hidden'}>${corpo}</div>`;
  const nota = { Shopee: ['Valores cobrados pela Shopee desde 01/10/2026.', 'https://viniensina.com.br/taxa-da-shopee/'], 'Mercado Livre': ['Estimativa. A comissão vai de 10% a 14% conforme a categoria, e o envio depende do peso.', 'https://viniensina.com.br/taxa-mercado-livre/'] };
  const canalV = (x, i) => `<section class="bloco canal"><div class="topo"><h2>${E(x.nome)}</h2><span class="conta" id="pc-${i}"></span></div>
    <div><p class="nota">Você recebe</p><p class="recebe" id="rc-${i}"></p></div><div class="barra" aria-hidden="true"><i id="br-${i}"></i></div><div class="conta-taxa" id="dc-${i}"></div>
    <div class="faixas"><div class="titulos"><span>Preço da peça</span><span class="tver">Taxa</span><span class="teditar"><span>Comissão</span><span>${nomeFixo(x)}</span></span></div>${x.faixas.map((f, j) => `<div class="faixal" id="fx-${i}-${j}"><span>${faixaTxt(x, j)}</span><span class="ver"></span><span class="editar"><span class="cx"><input id="t-${i}-${j}-pct" aria-label="Comissão, ${E(x.nome)}, ${faixaTxt(x, j)}" inputmode="decimal" value="${campoN(f.pct)}"><em>%</em></span><span class="cx"><em class="antes">R$</em><input id="t-${i}-${j}-fixo" aria-label="${nomeFixo(x)}, ${E(x.nome)}, ${faixaTxt(x, j)}" inputmode="decimal" value="${campoN(f.fixo)}"></span></span></div>`).join('')}</div>
    <div class="topo pe"><p class="nota">${nota[x.nome] ? `${nota[x.nome][0]} <a href="${nota[x.nome][1]}" target="_blank" rel="noopener">Ver fonte</a>` : 'Pix e dinheiro não têm taxa. Na maquininha, coloque a comissão dela.'}</p><button type="button" class="link" data-a="editarTaxa" aria-expanded="false">Alterar</button></div></section>`;
  return `<div class="cab"><div><h1>Ajustes</h1><p>${c.feito ? 'As mudanças valem para os próximos pedidos.' : 'Os valores são estimativas. Troque pelos seus e salve.'}</p></div></div>
  <form id="fcfg" class="ajustes"><div class="abas" role="tablist" aria-label="Partes dos ajustes" style="--n:${ABAS.length};--i:${ABAS.findIndex(([k]) => k === aba)}">${ABAS.map(([k, t]) => `<button type="button" role="tab" id="b-${k}" aria-controls="p-${k}" aria-selected="${k === aba}" data-a="aba" data-k="${k}">${t}</button>`).join('')}</div>
  ${painel('custos', `<div class="tres">${cartao('Materiais', [['kg', 'Filamento, por kg', 'R$', 'Um rolo de 1 kg'], ['kwh', 'Energia, por kWh', 'R$', 'Total da conta de luz dividido pelos kWh'], ['emb', 'Embalagem', 'R$', 'Por pacote enviado'], ['aviso', 'Avisar filamento em', 'g', 'Mostra "comprar" abaixo disso']])}${cartao('Impressora', [['impressora', 'Preço', 'R$', 'O que foi pago, com frete'], ['vida', 'Vida útil', 'h', 'Horas de uso até trocar'], ['watts', 'Consumo', 'W', 'Média durante a impressão'], ['falha', 'Reserva para falhas', '%', 'Cobre peças que saem ruins']])}${cartao('Seu ganho', [['hora', 'Hora de trabalho', 'R$', 'Só o trabalho manual'], ['margem', 'Lucro', '%', 'Sobre o preço de venda'], ['meta', 'Meta por mês', 'R$', 'Quanto você quer que sobre'], ['fixo', 'Custos fixos por mês', 'R$', 'MEI, anúncios, internet']])}</div>`)}
  ${painel('taxas', `<section class="bloco simula"><div><h2>Simule uma venda</h2><p>Veja quanto cada lugar desconta. O cálculo de preço já soma isso sozinho.</p></div><label class="cx"><em class="antes">R$</em><input id="v-preco" aria-label="Valor da venda" inputmode="decimal" autocomplete="off" value="${campoN(venda)}"></label></section><div class="tres">${c.canais.map(canalV).join('')}</div>`)}
  ${painel('impressora', '')}
  ${painel('conta', `<div class="dois">${temNuvem() ? `<section class="bloco"><h2>Acesso</h2><p>${nuvem.estado === 'falhou' ? 'Sem conexão agora. As mudanças estão guardadas neste aparelho e sobem depois.' : 'Seus dados ficam iguais em todos os aparelhos onde você entrar.'}</p><div class="acoes"><button type="button" class="b vazado" data-a="senha">Trocar senha</button><button type="button" class="b vazado" data-a="sair">Sair da conta</button></div></section>` : ''}<section class="bloco"><h2>Apresentação</h2><p>Um passeio de um minuto pelo painel.</p><div class="acoes"><button type="button" class="b vazado" data-a="tour">Rever apresentação</button></div></section><section class="bloco"><h2>Cópia de segurança</h2><p>${temNuvem() ? 'Um arquivo com tudo, para guardar onde quiser.' : 'Os dados ficam só neste navegador. Baixe uma cópia de vez em quando.'}</p><div class="acoes"><button type="button" class="b vazado" data-a="baixar">Baixar cópia</button><label class="b vazado">Restaurar cópia<input type="file" id="restaurar" accept="application/json,.json" hidden></label></div></section></div>`)}
  <div class="salvar" id="barra" hidden><p>Você tem mudanças não salvas.</p><div class="acoes"><button type="button" class="b vazado" data-a="descartar">Descartar</button><button class="b">Salvar ajustes</button></div></div></form>`;
}
function lerAjustes() {
  const c = structuredClone(db.cfg), f = $('#fcfg');
  for (const el of $$('[id^=a-]', f)) c[el.id.slice(2)] = Math.max(0, lerNumero(el.value));
  for (const el of $$('[id^=t-]', f)) { const [, i, j, k] = el.id.split('-'); c.canais[i].faixas[j][k] = Math.max(0, lerNumero(el.value)); }
  return c;
}
function pintarAjustes(abrir) {
  if (abrir) for (const [id, v] of Object.entries(rascunho)) { const el = $('#' + id); if (el) el.value = v; }
  venda = lerNumero($('#v-preco').value);
  lerAjustes().canais.forEach((k, i) => {
    const t = Math.min(taxa(venda, k), venda), pc = venda > 0 ? (t / venda) * 100 : 0, at = k.faixas.findIndex((f) => f.ate == null || venda <= f.ate);
    $(`#rc-${i}`).textContent = R(venda - t); $(`#pc-${i}`).textContent = t ? `${N(pc)}% do preço` : 'Sem taxa'; $(`#br-${i}`).style.width = `${100 - pc}%`; const fv = k.faixas[Math.max(0, at)], cm = (venda * fv.pct) / 100;
    $(`#dc-${i}`).innerHTML = t ? `<div><span>Comissão, ${N(fv.pct, 2)}% de ${R(venda)}</span><b>${R(cm)}</b></div><div><span>${nomeFixo(k)}${k.nome === 'Mercado Livre' ? ' estimado' : ', por peça'}</span><b>${R(t - cm)}</b></div><div class="soma"><span>Desconto total</span><b>${R(t)}</b></div>` : '<p>Fica tudo com você.</p>';
    k.faixas.forEach((f, j) => { const l = $(`#fx-${i}-${j}`); l.classList.toggle('vale', j === at && k.faixas.length > 1); $('.ver', l).textContent = f.pct || f.fixo ? [f.pct && `${N(f.pct, 2)}%`, f.fixo && R(f.fixo)].filter(Boolean).join(' + ') : 'Sem taxa'; });
  });
  const novo = Object.keys(rascunho).length > 0; $('#barra').hidden = !novo && (db.cfg.feito || ['impressora', 'conta'].includes(aba)); $('#barra p').textContent = novo ? 'Você tem mudanças não salvas.' : 'Confira os valores e salve para começar.'; $('[data-a=descartar]').hidden = !novo;
}
// O que a porta mostra: entrar, esqueci, enviado ou nova (chegou pelo link do e-mail).
const porta = { modo: 'entrar', email: '', erro: '', link: null };
const trancado = () => temNuvem() && (!logado() || porta.modo === 'nova');
function vEntrar() {
  const mail = `<label class="campo largo"><span>E-mail</span><span class="cx"><input type="email" id="e-mail" autocomplete="username" value="${E(porta.email)}" required></span></label>`, erro = `<p class="ruim largo" id="e-erro" role="alert">${porta.erro}</p>`, volta = '<button type="button" class="link" data-a="porta" data-m="entrar">Voltar para o login</button>';
  const corpo = {
    entrar: () => `<h1>Entrar</h1><p>Use o e-mail e a senha que você recebeu.</p>${mail}${campoSenha('e-senha', 'Senha', 'current-password')}${erro}<button class="b largo">Entrar</button>${window.SUPABASE?.recuperar ? '<button type="button" class="link" data-a="porta" data-m="esqueci">Esqueci a senha</button>' : ''}`,
    esqueci: () => `<h1>Esqueci a senha</h1><p class="fica">Informe o e-mail da sua conta. Você recebe um link para criar outra senha.</p>${mail}${erro}<button class="b largo">Enviar link</button>${volta}`,
    enviado: () => `<h1 tabindex="-1">Confira seu e-mail</h1><p class="fica">Se <b>${E(porta.email)}</b> tiver acesso ao painel, o link chega em alguns minutos. Olhe também no spam.</p>${volta}`,
    nova: () => `<h1>Crie uma nova senha</h1><p class="fica">Depois de salvar, você já entra no painel.</p><input type="email" autocomplete="username" value="${E(porta.email)}" hidden>${campoSenha('e-nova', 'Nova senha', 'new-password', 'Use pelo menos 8 caracteres.')}${campoSenha('e-rep', 'Repita a nova senha', 'new-password')}${erro}<button class="b largo">Salvar e entrar</button>`,
  }[porta.modo];
  return `<div class="porta"><section class="lado">${marca()}<p class="nomao">Wil<b>lab</b> Print</p><p>Painel de preços, pedidos e produção.</p></section><form id="fentrar" class="form">${corpo()}</form></div>`;
}
const SEM_REDE = 'Não foi possível conectar. Verifique a internet e tente de novo.';
async function enviarPorta(f) {
  const b = $('.b', f), rot = b.textContent, erro = (t) => { b.disabled = false; b.textContent = rot; $('#e-erro').textContent = t; }; $('#e-erro').textContent = ''; porta.erro = '';
  const espera = (t) => { b.disabled = true; b.textContent = t; }, dentro = async () => { porta.modo = 'entrar'; porta.email = ''; await lerMaquina(); conferir(); ir(tela); talvezApresentar(); };
  if (porta.modo === 'entrar') { espera('Entrando'); try { await entrar($('#e-mail').value, $('#e-senha').value); await dentro(); } catch (x) { erro(x.status === 400 ? 'E-mail ou senha não conferem.' : x.status === 429 ? 'Muitas tentativas. Espere alguns minutos.' : SEM_REDE); } }
  else if (porta.modo === 'esqueci') { porta.email = $('#e-mail').value.trim(); espera('Enviando'); try { await pedirSenha(porta.email); porta.modo = 'enviado'; mostrar(); $('#fentrar h1').focus(); } catch (x) { erro(x.status === 429 ? 'Já enviamos há pouco. Espere alguns minutos antes de pedir outro.' : x.codigo === 'email_address_not_authorized' ? 'O envio de e-mails do painel ainda não foi configurado.' : x.status ? 'Não deu para enviar o e-mail agora. Tente mais tarde.' : SEM_REDE); } }
  else if (porta.modo === 'nova') {
    const n = $('#e-nova').value; if (n.length < 8) return erro('A nova senha precisa ter pelo menos 8 caracteres.'); if (n !== $('#e-rep').value) return erro('As duas senhas não estão iguais.');
    espera('Salvando'); try { await criarSenha(porta.link, n); porta.link = null; await dentro(); toast('Senha trocada'); }
    catch (x) { if (x.status === 401 || x.status === 403) { Object.assign(porta, { modo: 'esqueci', link: null, erro: 'Esse link já venceu. Peça outro.' }); mostrar(); } else erro(x.codigo === 'same_password' ? 'Essa já é a senha atual. Escolha outra.' : x.status === 422 ? 'Essa senha é fácil de adivinhar. Escolha outra.' : SEM_REDE); }
  }
}
const mostrarTour = () => apresentar({ feito: db.cfg.feito, custosJa: () => { aba = 'custos'; ir('ajustes'); } });
function talvezApresentar() { if (temNuvem() && !trancado() && tela === 'hoje' && !dlg.open && !jaViu()) mostrarTour(); }

/* ---------- Janelas ---------- */
const dlg = $('#janela'); $('.nome').insertAdjacentHTML('afterbegin', marca());
function janela(titulo, corpo, botao, extra = '') { dlg.innerHTML = `<form method="dialog" class="form"><div class="cab"><h2>${titulo}</h2><button type="button" class="link" data-a="fechar">Fechar</button></div>${corpo}<p class="ruim largo" id="j-erro" role="alert"></p><div class="acoes largo"><button class="b">${botao}</button>${extra}</div></form>`; dlg.oninput = null; dlg.showModal(); }
let salvarJanela = () => {};
const opc = (l, s) => l.map(([v, t]) => `<option value="${E(v)}" ${v === s ? 'selected' : ''}>${E(t)}</option>`).join('');
// imp: impressões que passam a ser deste pedido assim que ele é criado.
function janelaPedido(o, avulsa, imp) {
  const fs = fontes(), fil = vivos('filamentos'), novo = !o.id;
  const livre = novo && !avulsa, EMBRANCO = { nome: '', g: 0, h: 0, m: 0, qtd: 1, mesas: 1, manual: 10, extras: 0 }; // livre: dá para escolher a peça ou informar uma nova
  const de = (p) => ({ g: n0(p.g) / Math.max(1, n0(p.qtd)), h: (n0(p.h) + n0(p.m) / 60) / Math.max(1, n0(p.qtd)), mesas: Math.max(1, n0(p.mesas)) });
  const atual = novo ? de(avulsa || EMBRANCO) : { g: o.gPeca ?? o.gramas / (1 + db.cfg.falha / 100), h: o.horas, mesas: Math.max(1, n0(o.mesas)) };
  const campos = (x) => { const m = Math.round(x.h * 60), s = (n) => (x.g > 0 ? String(n) : ''); return { 'p-g': s(Math.round(x.g * 10) / 10), 'p-h': s(Math.floor(m / 60)), 'p-min': s(m % 60), 'p-mesas': String(x.mesas) }; }, c0 = campos(atual);
  const primeira = `<option value="">${livre ? 'Peça nova' : E(o.nome || avulsa.nome)}</option>`;
  janela(novo ? 'Novo pedido' : 'Pedido', `<label class="campo largo"><span>Peça</span><span class="cx"><select id="p-peca" ${novo && !imp ? '' : 'disabled'}>${primeira}${novo && !imp ? grupos(fs.filter((x) => !avulsa || !mesmoNome(x.nome, avulsa.nome)), '') : ''}</select></span></label>${livre ? '<label class="campo largo" id="p-cnome"><span>Nome da peça</span><span class="cx"><input id="p-nome" maxlength="60" placeholder="Ex.: suporte de celular"></span></label>' : ''}
    <details class="mais largo" ${atual.g > 0 ? '' : 'open'}><summary>Peso, tempo e mesas</summary><div class="form">${inp('p-g', 'Peso de cada', campoN(c0['p-g']), 'g')}<div class="campo"><span>Tempo de cada</span><div class="par"><span class="cx"><input id="p-h" aria-label="Horas" inputmode="numeric" value="${c0['p-h']}"><em>h</em></span><span class="cx"><input id="p-min" aria-label="Minutos" inputmode="numeric" value="${c0['p-min']}"><em>min</em></span></div></div>${inp('p-mesas', 'Mesas para completar cada', c0['p-mesas'], '', '', 'Use mais de 1 quando for um kit impresso em partes.')}</div></details>
    <label class="campo"><span>Cliente</span><span class="cx"><input id="p-cliente" value="${E(o.cliente)}" maxlength="60"></span></label><label class="campo"><span>WhatsApp</span><span class="cx"><input id="p-fone" type="tel" value="${E(o.fone)}" placeholder="47 99999-0000"></span></label>
    <label class="campo"><span>Onde vendeu</span><span class="cx"><select id="p-canal">${opc(db.cfg.canais.map((c) => [c.nome, c.nome]), o.canal || db.cfg.canais[canal].nome)}</select></span></label>${inp('p-qtd', 'Quantidade', o.qtd || (avulsa ? avulsa.lote : 1))}
    ${inp('p-preco', 'Preço de cada', o.preco == null ? '' : o.preco.toFixed(2), 'R$')}<div class="campo" id="p-cpago"><label for="p-pago">Já recebeu</label><span class="cx"><em class="antes">R$</em><input id="p-pago" inputmode="decimal" autocomplete="off" value="${campoN(o.pago || '')}" placeholder="0, ou o sinal"></span></div><label class="campo"><span>Prazo</span><span class="cx"><input id="p-prazo" type="date" value="${o.prazo ?? mais(5)}"></span></label>
    <label class="campo"><span>Filamento</span><span class="cx"><select id="p-fil">${opc([['', 'Escolher depois'], ...fil.map((f) => [f.id, f.nome])], o.filId || (imp ? principal(impressao(imp.ids[0])?.uso, maq(), '') : ''))}</select></span></label>
    ${novo ? '' : `<label class="campo"><span>Etapa</span><span class="cx"><select id="p-status">${opc([...ST, 'Cancelado'].map((s) => [s, s]), o.status)}</select></span></label>`}
    <div class="largo resumo" id="p-conta" aria-live="polite"></div>`, novo ? 'Criar pedido' : 'Salvar pedido', novo ? '' : `<button type="button" class="link" data-a="apagar" data-k="pedidos" data-id="${o.id}">Apagar pedido</button>`);
  const qt = () => Math.max(1, Math.round(lerNumero($('#p-qtd').value))), escolhida = () => fs.find((x) => x.id === $('#p-peca').value) || avulsa || { ...EMBRANCO, nome: $('#p-nome').value.trim() };
  // Lê o que está nos campos. Sem mexer neles, vale o número exato de origem, sem arredondar.
  const lido = (base) => { const b = campos(base), v = (k) => $('#' + k).value.replace('.', ','), igual = (k) => v(k) === campoN(b[k]); return { g: igual('p-g') ? base.g : Math.max(0, lerNumero(v('p-g'))), h: igual('p-h') && igual('p-min') ? base.h : Math.max(0, lerNumero(v('p-h')) + lerNumero(v('p-min')) / 60), mesas: Math.max(1, Math.round(lerNumero(v('p-mesas')))) }; };
  const cus = () => {
    if (!novo) { const l = lido(atual), x = corrigir(o, l.g, l.h, db.cfg); return { ...x, mesas: l.mesas, custo: o.junto && o.emb ? x.custo - o.emb / o.qtd + o.emb / qt() : x.custo }; }
    const p = escolhida(), l = lido(de(p)), junto = p.junto !== false, porMesa = Math.max(1, n0(p.qtd)), c = custo({ manual: p.manual, extras: p.extras, qtd: 1, g: l.g, h: l.h, m: 0 }, db.cfg, qt(), junto);
    return { custo: c.total, maoObra: c.maoObra, horas: c.horas, gramas: c.gramas, nome: p.nome || (livre ? '' : 'Peça sem nome'), emb: db.cfg.emb, junto, porMesa, mesas: l.mesas, gPeca: l.g };
  };
  const can = () => db.cfg.canais.find((c) => c.nome === $('#p-canal').value);
  let mexeu = o.preco != null, conferido = '';
  const conta = () => {
    const c = cus(), p = lerNumero($('#p-preco').value), q = qt(), x = { ...c, preco: p, qtd: q, taxa: taxa(p, can()) }, g = c.gPeca ?? c.gramas, dir = $('#p-canal').value === db.cfg.canais[0].nome, d = p * q - lerNumero($('#p-pago').value); $('#p-cpago').hidden = !dir;
    if (!(g > 0)) { $('#p-conta').innerHTML = '<p>Informe o peso e o tempo para ver o preço.</p>'; return; }
    const oque = c.mesas > 1 ? `${q} ${q > 1 ? 'kits' : 'kit'} em ${c.mesas} mesas` : `${q} ${q > 1 ? 'peças' : 'peça'}`;
    $('#p-conta').innerHTML = `<p><b>${oque}, ${R(p * q)}</b></p><p>${g * q >= 1000 ? `${N((g * q) / 1000, 1)} kg` : `${N(g * q)} g`} de filamento e ${tempo(c.horas * q)} de impressão.</p><p class="${lucro(x) < -.004 ? 'ruim' : ''}">${lucro(x) < -.004 ? `Prejuízo de ${R(-lucro(x))} nesse preço.` : `Ficam ${R(ficaParaEle(x))} para você.`}${dir && lerNumero($('#p-pago').value) > 0 ? (d > .004 ? ` Falta receber ${R(d)}.` : ' Tudo pago.') : ''}</p>${alertaPeso(g, q, 'virarKit')}`;
  };
  const sugere = () => { const c = cus(); if (!mexeu) $('#p-preco').value = (c.gPeca ?? c.gramas) > 0 ? campoN((preco(c.custo, can(), db.cfg.margem) ?? 0).toFixed(2)) : ''; conta(); };
  dlg.oninput = (e) => {
    if (e.target.id === 'p-preco') mexeu = true;
    if (e.target.id === 'p-peca') { const x = campos(de(escolhida())); for (const k in x) $('#' + k).value = campoN(x[k]); if (livre) { $('#p-cnome').hidden = !!e.target.value; $('#p-g').closest('details').open = !e.target.value; } }
    e.target.matches('#p-peca,#p-canal,#p-qtd,#p-g,#p-h,#p-min,#p-mesas') ? sugere() : conta();
  };
  sugere();
  salvarJanela = () => {
    const c = cus(), p = lerNumero($('#p-preco').value), q = Math.round(lerNumero($('#p-qtd').value)), status = $('#p-status')?.value || imp?.status || 'Na fila', g = c.gPeca ?? c.gramas, chave = `${g}|${q}`;
    if (livre && !$('#p-peca').value && !c.nome.trim()) { $('#p-nome').focus(); return 'Dê um nome à peça.'; }
    if (p <= 0 && g > 0) return 'Informe o preço de cada.'; if (q < 1) return 'A quantidade precisa ser 1 ou mais.';
    if (!(g > 0)) { $('#p-g').closest('details').open = true; $('#p-g').focus(); return 'Informe o peso. Ele aparece no app da Bambu antes de imprimir.'; }
    if (status !== 'Na fila' && status !== 'Cancelado' && !$('#p-fil').value && fil.length) return 'Escolha o filamento para descontar do estoque.';
    if (pesoEstranho(g, q) && conferido !== chave && (novo || g !== atual.g || q !== o.qtd)) { conferido = chave; return `São ${N((g * q) / 1000, 1)} kg de filamento. Se estiver certo, toque de novo para salvar.`; }
    const pecaId = novo ? (vivos('pecas').some((x) => x.id === $('#p-peca').value) ? $('#p-peca').value : avulsa && vivos('pecas').some((x) => x.id === avulsa.id) ? avulsa.id : '') : o.pecaId;
    const x = salvar('pedidos', { ...o, nome: c.nome, custo: c.custo, maoObra: c.maoObra, horas: c.horas, gramas: c.gramas, emb: c.emb, junto: c.junto, porMesa: c.porMesa, mesas: c.mesas || 1, gPeca: c.gPeca, pecaId, data: o.data || iso(), cliente: $('#p-cliente').value.trim(), fone: $('#p-fone').value.trim(), canal: $('#p-canal').value, qtd: q, preco: p, taxa: taxa(p, can()), prazo: $('#p-prazo').value, pago: $('#p-canal').value === db.cfg.canais[0].nome ? (o.pago == null && o.status === 'Entregue' && !$('#p-pago').value ? null : Math.min(p * q, Math.max(0, lerNumero($('#p-pago').value)))) : null, filId: $('#p-fil').value, status, entregueEm: status === 'Entregue' ? o.entregueEm || iso() : null });
    if (imp) { for (const id of imp.ids) ligar(id, x.id); achando = trocando = ''; conferir(); }
    if (avulsa && !imp && modo === 'nova') pecaNova(true); if (novo && !imp) tela = 'pedidos'; toast(novo ? 'Pedido criado' : 'Pedido salvo');
  };
}
function janelaFil(f, compra) {
  dlg.oninput = null;
  if (compra) { janela(`Comprei mais ${E(f.nome)}`, inp('f-g', 'Peso comprado', 1000, 'g') + inp('f-pago', 'Valor pago', '', 'R$'), 'Somar ao estoque'); }
  else janela(f.id ? 'Filamento' : 'Novo filamento', `<label class="campo largo"><span>Tipo e cor</span><span class="cx"><input id="f-nome" value="${E(f.nome)}" placeholder="Ex.: PLA azul" maxlength="40" required></span></label><label class="campo"><span>Cor</span><span class="cx"><input id="f-cor" type="color" value="${E(f.cor || '#2F6FDE')}"></span></label>${inp('f-g', 'Total comprado', f.g ?? 1000, 'g')}${inp('f-pago', 'Total pago', f.pago ?? '', 'R$')}${inp('f-testes', 'Gasto em testes', f.testes || '', 'g')}`, 'Salvar filamento', f.id ? `<button type="button" class="link" data-a="apagar" data-k="filamentos" data-id="${f.id}">Apagar filamento</button>` : '');
  salvarJanela = () => {
    const g = lerNumero($('#f-g').value), pago = lerNumero($('#f-pago').value); if (g <= 0) return 'Informe o peso em gramas.';
    if (compra) salvar('filamentos', { ...f, g: f.g + g, pago: n0(f.pago) + pago, ultimo: Math.max(g, resta(f, vivos('pedidos'), maq()) + g) });
    else { const nome = $('#f-nome').value.trim(); if (!nome) return 'Dê um nome ao filamento.'; salvar('filamentos', { ...f, nome, cor: $('#f-cor').value, g, pago, testes: lerNumero($('#f-testes').value), ultimo: f.ultimo || g }); }
    toast(compra ? 'Estoque atualizado' : 'Filamento salvo');
  };
}
function janelaImpressora() {
  const refaz = agente?.configurado, op = () => { const l = agente?.achadas || [], at = refaz && !l.some((x) => x.serie === agente.serie) ? [[agente.serie, `Atual, ${agente.ip}`]] : []; return [...l.map((x) => [x.serie, `${nomeImp(x)} (${x.ip})`]), ...at, ['', 'Informar o IP']]; };
  janela('Conectar impressora', `<label class="campo largo"><span>Impressora</span><span class="cx"><select id="m-serie">${opc(op(), refaz ? agente.serie : op()[0][0])}</select></span></label>
    <label class="campo largo" id="m-cip"><span>IP da impressora</span><span class="cx"><input id="m-ip" inputmode="decimal" autocomplete="off" placeholder="192.168.0.20"></span></label>
    <label class="campo largo" id="m-csn" hidden><span>Número de série</span><span class="cx"><input id="m-sn" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24"></span><small>Na tela da impressora, em Configurações, ou na etiqueta dela.</small></label>
    <label class="campo largo"><span>Código de acesso</span><span class="cx"><input id="m-codigo" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="16"></span><small>Na tela da A1: Configurações, terceira página, LAN Only Mode. O código aparece ali. Não precisa ligar esse modo.</small></label>
    ${campoSenha('m-senha', 'Sua senha do painel', 'current-password', 'Confirma que é você. O agente não recebe a senha.')}<p class="nota largo" id="m-espera" hidden>Testando a conexão. Pode levar uns 20 segundos.</p>`, 'Conectar');
  const ver = () => { $('#m-cip').hidden = !!$('#m-serie').value; if ($('#m-serie').value) $('#m-csn').hidden = true; }; ver(); dlg.oninput = ver;
  dlg.addEventListener('agente', () => { const s = $('#m-serie'); if (!s || !agente) return; const l = op(); if (l.length === s.options.length) return; const v = s.value, eraIP = !v && !$('#m-ip').value; s.innerHTML = opc(l, eraIP ? l[0][0] : v); ver(); });
  salvarJanela = async () => {
    const serie = $('#m-serie').value, ip = serie ? agente.achadas.find((x) => x.serie === serie)?.ip || agente.ip : $('#m-ip').value.trim(), codigo = $('#m-codigo').value.trim(), b = $('#janela .acoes .b');
    if (!/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(ip)) return 'Informe o IP que aparece na tela da impressora, como 192.168.0.20.'; if (!codigo) return 'Informe o código de acesso.';
    b.disabled = true; $('#m-espera').hidden = false; $('#j-erro').textContent = '';
    try {
      const renovacao = await sessaoDoAgente($('#m-senha').value).catch((x) => { throw Object.assign(new Error('senha'), { status: x.status }); });
      const r = await configurar({ ip, serie: serie || $('#m-sn').value.trim(), codigo, url: nuvem.url, chave: nuvem.chave, renovacao });
      if (r.erro === 'serie' && !serie && $('#m-csn').hidden) { $('#m-csn').hidden = false; $('#m-sn').focus(); return 'Achei a impressora, mas falta o número de série dela.'; }
      if (!r.ok) return { codigo: 'A impressora recusou o código. Confira na tela dela, diferenciando maiúsculas.', rede: 'Não alcancei a impressora. Veja se ela está ligada, no mesmo Wi-Fi e se o IP está certo.', serie: 'A impressora respondeu, mas não mandou os dados. Feche o Bambu Studio e tente de novo.', conta: 'O agente não aceitou a conta. Recarregue a página e tente de novo.' }[r.erro] || 'Não deu para conectar.';
      agente = await lerAgente(); vistaImp = ''; toast(r.inicia ? 'Impressora conectada' : 'Conectada. O agente não conseguiu se programar para abrir com o Windows.'); setTimeout(olhar, 7000);
    } catch (x) { return x.message === 'senha' ? (x.status === 400 ? 'A senha não confere.' : 'Sem conexão com a nuvem. Tente de novo.') : 'O agente parou de responder. Abra ele de novo.'; }
    finally { b.disabled = false; if ($('#m-espera')) $('#m-espera').hidden = true; }
  };
}
let tt; function toast(t, desfazer) { const x = $('#toast'); x.innerHTML = `<span>${E(t)}</span>${desfazer ? '<button>Desfazer</button>' : ''}`; if (desfazer) $('button', x).onclick = () => { desfazer(); x.className = ''; mostrar(); }; x.className = 'on'; clearTimeout(tt); tt = setTimeout(() => { x.className = ''; }, desfazer ? 7000 : 3200); }

function baixar(b, nome) { const u = URL.createObjectURL(b); Object.assign(document.createElement('a'), { href: u, download: nome }).click(); setTimeout(() => URL.revokeObjectURL(u), 1e4); }
async function abrirArquivo(f) {
  lerCalc(); let d; try { d = await ler3mf(await f.arrayBuffer()); } catch { return toast('Não consegui ler. Escolha um arquivo .3mf do Bambu Studio.'); }
  if (!d) return toast('Este arquivo ainda não foi fatiado. No Bambu Studio, fatie e exporte o arquivo fatiado.');
  let foto = null; if (d.png) try { const i = await createImageBitmap(new Blob([d.png], { type: 'image/png' })), c = Object.assign(document.createElement('canvas'), { width: 160, height: 160 }), e = 160 / Math.max(i.width, i.height); c.getContext('2d').drawImage(i, (160 - i.width * e) / 2, (160 - i.height * e) / 2, i.width * e, i.height * e); foto = c.toDataURL('image/webp', .8); } catch {}
  const min = Math.round(d.segundos / 60); blob = f;
  calc = { ...calc, nome: calc.nome || f.name.replace(/(\.gcode)?\.3mf$/i, '').replace(/[_-]+/g, ' '), g: Math.round(d.gramas * 10) / 10, h: Math.floor(min / 60), m: min % 60, qtd: d.objetos, mesas: d.mesas, foto, arq: { nome: f.name } }; digitar = true;
  mostrar(); toast(d.mesas > 1 ? `Somei as ${d.mesas} mesas como um kit. Confira.` : `Preenchido. Confira se saem ${d.objetos} ${d.objetos > 1 ? 'peças' : 'peça'} por impressão.`);
}
function exemplos() {
  const f0 = Date.now();
  const p = [['Suporte de celular', 80, 4, 0, 1, 10, 0], ['Placa Pix com QR code', 60, 2, 30, 1, 10, 0], ['Chaveiro personalizado', 60, 3, 0, 6, 5, .5]].map(([nome, g, h, m, qtd, manual, extras]) => salvar('pecas', { nome, g, h, m, qtd, manual, extras, ex: true }));
  const f = [['PLA azul', '#2F6FDE', 1000], ['PLA laranja', '#F2541B', 1000], ['PLA branco', '#F2F2EC', 1000]].map(([nome, cor, g]) => salvar('filamentos', { nome, cor, g, pago: 100, testes: nome === 'PLA branco' ? 860 : 60, ultimo: 1000, ex: true }));
  [[0, 0, 'Marina', 2, 'Direto', 45, 'Entregue', 0], [2, 1, 'Escola do bairro', 30, 'Direto', 12, 'Entregue', 0], [1, 0, 'Padaria', 2, 'Direto', 50, 'Entregue', 0], [1, 1, 'Barbearia', 1, 'Direto', 45, 'Pronto', 1], [0, 0, 'Lucas', 1, 'Shopee', 49.9, 'Imprimindo', 0], [2, 2, 'Time de futsal', 12, 'Direto', 12, 'Na fila', 4]].forEach(([a, b, cliente, qtd, cn, pr, status, d]) => { const c = custo(p[a], db.cfg); salvar('pedidos', { ex: true, pecaId: p[a].id, nome: p[a].nome, filId: f[b].id, cliente, fone: '', qtd, canal: cn, preco: pr, taxa: taxa(pr, db.cfg.canais.find((x) => x.nome === cn)), custo: c.total, maoObra: c.maoObra, horas: c.horas, gramas: c.gramas, data: iso(), prazo: mais(d), status, entregueEm: status === 'Entregue' ? iso() : null }); });
  if (!temNuvem()) { const o = vivos('pedidos').find((x) => x.cliente === 'Lucas'); Object.assign(maquina, { visto: new Date(f0 + 864e5).toISOString(), lista: [], estado: { id: 'exemplo', nome: 'Suporte de celular', situacao: 'imprimindo', pct: 64, bico: { agora: 220, meta: 220 }, mesa: { agora: 65, meta: 65 }, minutos: 86, camada: 121, camadas: 190, ams: [['PLA', '#2F6FDE', true], ['PLA', '#F2541B'], ['PLA', '#F2F2EC'], ['', '']].map(([tipo, cor, usando], i) => ({ vaga: i + 1, tipo, cor, usando: !!usando, resta: -1 })) } }); salvar('vinculos', { id: 'exemplo', pedidoId: o.id, pecas: 1, ex: true }); }
}

/* ---------- Navegação e eventos ---------- */
const T = { hoje: vHoje, preco: vPreco, pedidos: vPedidos, catalogo: vCatalogo, estoque: vEstoque, ajustes: vAjustes };
function mostrar(anima) {
  const trava = trancado(); chaveVista = chaveMaq(); document.body.classList.toggle('fora', trava); $('meta[name=theme-color]').content = trava ? '#143231' : '#E9EEEC';
  $('#tela').innerHTML = trava ? vEntrar() : T[tela](); if (!trava && tela === 'preco') saida(anima); if (!trava && tela === 'ajustes') { pintarAjustes(true); vistaImp = ''; pintarImpressora(); verAgente(); } if (!trava && tela === 'catalogo' && anima) buscarVitrine();
  $('#tela').classList.toggle('anima', !!anima); $('nav').style.setProperty('--i', Object.keys(T).indexOf(tela)); $$('nav [data-t]').forEach((b) => (b.dataset.t === tela ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
}
const parado = matchMedia('(prefers-reduced-motion: reduce)');
function contar(el, de, ate, f = R) { if (parado.matches || !el || de === ate) return; const t0 = performance.now(); (function q(t) { const p = Math.min(1, Math.max(0, (t - t0) / 450)), k = 1 - (1 - p) ** 3; if (!el.isConnected) return; el.textContent = f(p === 1 ? ate : de + (ate - de) * k); if (p < 1) requestAnimationFrame(q); })(t0); }
const valorDe = (el) => lerNumero(el?.textContent);
function ir(t) { const k = Object.keys(T); $('#tela').style.setProperty('--dir', k.indexOf(t) < k.indexOf(tela) ? -1 : 1); tela = t; mostrar(true); scrollTo(0, 0); if (t === 'hoje') $$('.kpis dd').slice(0, 2).forEach((d) => contar(d, 0, valorDe(d))); }
const A = {
  verSenha(b) { const i = $('#' + b.dataset.alvo), v = i.type === 'password', t = v ? 'Ocultar senha' : 'Mostrar senha'; i.type = v ? 'text' : 'password'; b.setAttribute('aria-pressed', v); b.setAttribute('aria-label', t); b.title = t; b.classList.remove('pisca'); void b.offsetWidth; b.classList.add('pisca'); },
  aba(b) { aba = b.dataset.k; b.parentElement.style.setProperty('--i', ABAS.findIndex(([k]) => k === aba)); $$('[role=tab]').forEach((x) => x.setAttribute('aria-selected', x === b)); $$('.aba').forEach((x) => { x.hidden = x.id !== 'p-' + aba; }); pintarAjustes(); if (aba === 'impressora') { vistaImp = ''; pintarImpressora(); verAgente(); } },
  async procurarAgente() { procurando = true; pintarImpressora(); await verAgente(true); procurando = false; tentou = true; if (agente) toast('Agente encontrado'); pintarImpressora(); },
  async atualizarAgente() {
    atualizando = true; pintarImpressora(); let recusou = false; atualizar().then((x) => { recusou = !x.ok; }).catch(() => {}); // a conexão cai quando a versão nova assume
    for (let i = 0; i < 25 && !recusou; i++) { await new Promise((ok) => setTimeout(ok, 2000)); const n = await lerAgente(); if (n && n.versao >= VERSAO) { agente = n; break; } }
    atualizando = false; pintarImpressora(); toast(agente?.versao >= VERSAO ? 'Agente atualizado' : 'Não deu para atualizar agora. O agente tenta de novo sozinho.');
  },
  ligarImpressora: () => janelaImpressora(),
  async removerAgente(b) { if (b.dataset.certeza) { try { await remover(); agente = null; tentou = false; pintarImpressora(); toast('Agente removido deste computador'); } catch { toast('O agente não respondeu. Tente de novo.'); } return; } b.dataset.certeza = 1; b.textContent = 'Confirmar remoção'; setTimeout(() => { if (b.isConnected) { delete b.dataset.certeza; b.textContent = 'Remover deste computador'; } }, 4000); },
  editarTaxa(b) { const c = b.closest('.canal'), v = c.classList.toggle('editando'); b.textContent = v ? 'Pronto' : 'Alterar'; b.setAttribute('aria-expanded', v); if (v) $('.editar input', c).focus(); },
  descartar() { rascunho = {}; mostrar(); toast('Mudanças descartadas'); },
  senha() {
    dlg.oninput = null; janela('Trocar senha', campoSenha('s-atual', 'Senha atual', 'current-password') + campoSenha('s-nova', 'Nova senha', 'new-password', 'Use pelo menos 8 caracteres.') + campoSenha('s-rep', 'Repita a nova senha', 'new-password'), 'Trocar senha');
    salvarJanela = async () => {
      const [a, n, r] = ['atual', 'nova', 'rep'].map((k) => $('#s-' + k).value), b = $('#janela .acoes .b');
      if (n.length < 8) return 'A nova senha precisa ter pelo menos 8 caracteres.'; if (n !== r) return 'As duas senhas novas não são iguais.'; if (n === a) return 'A nova senha precisa ser diferente da atual.';
      b.disabled = true; try { await trocarSenha(a, n); toast('Senha trocada'); }
      catch (x) { return x.atual ? 'A senha atual não confere.' : x.status === 422 ? 'Escolha uma senha mais forte, com letras e números.' : x.status === 429 ? 'Muitas tentativas. Espere um minuto e tente de novo.' : x.status ? 'Não foi possível trocar agora. Tente de novo em instantes.' : 'Sem conexão. Tente de novo quando a internet voltar.'; }
      finally { b.disabled = false; }
    };
  },
  ir: (b) => ir(b.dataset.t), fechar: () => dlg.close(), novoPedido: () => janelaPedido({}), editarPedido: (b) => janelaPedido(achar('pedidos', b.dataset.id)),
  destino(b) {
    const { id, d } = b.dataset, im = impressao(id); achando = trocando = '';
    if (d === 'trocar') trocando = id;
    else if (d === 'pedido') { if (abertosParaLigar().length) achando = id; else return pedidoDaImpressora(im); }
    else if (d === 'novo') return pedidoDaImpressora(im);
    else if (d !== 'voltar') { ligar(id, d); conferir(); toast(DESTINO[d] ? `Anotado: ${DESTINO[d].toLowerCase()}` : 'Impressão ligada ao pedido'); }
    mostrar(); $(`[data-a=destino][data-id="${id}"]`)?.focus();
  },
  vendi(b) { const l = prontas().find((x) => x.nome === b.dataset.n); if (l) janelaPedido({ nome: l.nome }, { ...l.f, lote: 1, junto: true }, { ids: l.ids.slice(0, l.mesas), status: 'Imprimindo' }); },
  modo(b) { if (b.dataset.m === 'lista') usarFonte(fontes()[0].id); else pecaNova(); mostrar(); $(`[data-a=modo][data-m=${modo}]`).focus(); },
  corrigirPeca() { digitar = true; mostrar(); $('#c-g').focus(); },
  virarKit() { const q = Math.round(lerNumero($('#p-qtd').value)); $('#p-mesas').value = q; $('#p-qtd').value = 1; dlg.oninput({ target: $('#p-qtd') }); },
  loteKit() { calc.mesas = Math.max(2, Math.round(calc.lote)); calc.lote = 1; digitar = true; mostrar(); },
  novoItem: () => janelaItem({}), editarItem: (b) => janelaItem(vit.itens.find((x) => x.id === b.dataset.id)), dadosLoja: () => janelaLoja(), relerVitrine() { vitErro = false; mostrar(true); },
  async copiarLink() { try { await navigator.clipboard.writeText(`https://${ENDERECO}`); toast('Link copiado. Cole na bio do Instagram.'); } catch { toast(ENDERECO); } },
  async moverItem(b) {
    const l = [...vit.itens], i = l.findIndex((x) => x.id === b.dataset.id), j = i + +b.dataset.d; if (j < 0 || j >= l.length) return; const antes = vit.itens; [l[i], l[j]] = [l[j], l[i]];
    const novo = l.map((x, k) => ({ ...x, ordem: k })), muda = novo.filter((x) => antes.find((y) => y.id === x.id).ordem !== x.ordem); vit.itens = novo; mostrar(); ($(`[data-a=moverItem][data-id="${b.dataset.id}"][data-d="${b.dataset.d}"]:not(:disabled)`) || $(`[data-a=moverItem][data-id="${b.dataset.id}"]:not(:disabled)`))?.focus();
    try { await ordenar(muda); } catch { toast('Não deu para mudar a ordem. Confira a internet.'); buscarVitrine(); }
  },
  async apagarItem(b) { const x = vit.itens.find((y) => y.id === dlg.dataset.item); if (b.dataset.certeza !== '1') { b.dataset.certeza = '1'; b.textContent = 'Toque de novo para apagar'; return; } b.disabled = true; try { await apagarItem(x); vit.itens = vit.itens.filter((y) => y !== x); dlg.close(); mostrar(); toast('Peça apagada do catálogo'); } catch { b.disabled = false; $('#j-erro').textContent = 'Não deu para apagar. Confira a internet.'; } },
  venderItem() { const x = vit.itens.find((y) => y.id === dlg.dataset.item), f = fontes().find((y) => mesmoNome(y.nome, x.nome)); dlg.close(); janelaPedido({ nome: x.nome, ...(x.preco ? { preco: Number(x.preco) } : {}) }, { manual: 10, extras: 0, g: 0, h: 0, m: 0, qtd: 1, mesas: 1, ...f, nome: x.nome, lote: 1, junto: true }); },
  async levarCatalogo() { lerCalc(); if (!vit) await buscarVitrine(); if (!vit) return toast('Sem conexão. O catálogo fica na nuvem.'); const c = custo(calc, db.cfg).total, p = calc.cobrar || preco(c, db.cfg.canais[0], db.cfg.margem); ir('catalogo'); janelaItem({ nome: calc.nome, preco: p }); },
  avisos: () => janelaAvisos(), recarregar: () => location.reload(),
  async ligarAvisos(b) { b.disabled = true; b.textContent = 'Ativando'; try { const ok = await ligarAvisos(sessaoAtual().uid); toast(ok ? 'Notificações ativadas' : 'O navegador não permitiu as notificações.'); } catch { toast('Não deu para ativar agora. Tente de novo.'); } sitAvisos = await situacao(); pintarAvisos(); },
  async desligarAvisos() { try { await desligarAvisos(); toast('Notificações desativadas'); } catch { toast('Sem conexão. Tente de novo.'); } sitAvisos = await situacao(); pintarAvisos(); },
  avancar(b) { const o = achar('pedidos', b.dataset.id), s = ST[ST.indexOf(o.status) + 1]; if (s === 'Imprimindo' && !o.filId && vivos('filamentos').length) { janelaPedido(o); $('#p-status').value = s; $('#j-erro').textContent = 'Escolha o filamento para descontar do estoque.'; return; }
    const antes = { ...o }; salvar('pedidos', { ...o, status: s, entregueEm: s === 'Entregue' ? iso() : null }); mostrar(); $(`.pedido [data-id="${o.id}"]`)?.closest('.pedido').classList.add('subiu'); const falta = s === 'Entregue' ? deve({ ...o, pago: o.pago ?? 0 }) : 0; if (falta && o.pago == null) salvar('pedidos', { ...achar('pedidos', o.id), pago: 0 }); if (falta) mostrar(); toast(falta ? `Entregue. Falta receber ${R(falta)}.` : s === 'Entregue' ? `Entregue. Mais ${R(ficaParaEle(o))} para você.` : `Agora: ${s.toLowerCase()}`, () => salvar('pedidos', antes)); },
  recebi(b) { const antes = { ...achar('pedidos', b.dataset.id) }, v = deve(antes); salvar('pedidos', { ...antes, pago: antes.preco * antes.qtd }); mostrar(); toast(`Recebido: ${R(v)}`, () => salvar('pedidos', antes)); },
  canal(b) { const de = valorDe($('.calc .preco')); canal = +b.dataset.i; saida(); contar($('.calc .preco'), de, valorDe($('.calc .preco'))); $(`[data-a=canal][data-i="${canal}"]`).focus(); },
  salvarPeca() { lerCalc(); if (!calc.nome) { digitar = true; mostrar(); $('#c-nome').focus(); return toast('Dê um nome à peça para guardar.'); } const { cobrar, lote, junto, ...p } = calc, arq = blob, x = salvar('pecas', { ...(catalogo ? achar('pecas', catalogo) : {}), ...p }); blob = null; usarFonte(x.id); guardada = null; mostrar(); toast('Peça guardada');
    if (arq) guardar(x.id, arq).then((r) => { if (r.nuvem) salvar('pecas', { ...achar('pecas', x.id), arq: { ...x.arq, nuvem: true } }); if (!r.aqui && !r.nuvem) toast('A peça foi guardada, mas o arquivo não coube neste aparelho.'); }); },
  async baixarArq(b) { const p = achar('pecas', b.dataset.id); try { const f = await pegar(p.id); if (!f) throw 0; baixar(f, p.arq.nome); } catch { toast('Este arquivo está em outro aparelho ou a internet caiu.'); } },
  abrirPeca(b) { usarFonte(b.dataset.id); ir('preco'); },
  pedirCalc() { lerCalc(); if (!calc.nome) { digitar = true; mostrar(); $('#c-nome').focus(); return toast('Dê um nome à peça para criar o pedido.'); } if (!(calc.g > 0)) { $('#c-g').focus(); return toast('Informe o peso da impressão.'); } janelaPedido({ nome: calc.nome, ...(calc.cobrar ? { preco: calc.cobrar } : {}) }, { ...calc, id: catalogo }); },
  novoFil: () => janelaFil({}), editarFil: (b) => janelaFil(achar('filamentos', b.dataset.id)), comprar: (b) => janelaFil(achar('filamentos', b.dataset.id), true),
  apagar(b) { const { k, id } = b.dataset, x = achar(k, id); salvar(k, { ...x, del: true }); if (catalogo === id) pecaNova(true); if (dlg.open) dlg.close(); mostrar(); toast(`${x.nome} apagado`, () => salvar(k, { ...x })); },
  porta(b) { porta.email = $('#e-mail')?.value || porta.email; porta.modo = b.dataset.m; porta.erro = ''; mostrar(); $('#fentrar input:not([hidden])')?.focus(); }, tour: mostrarTour,
  todos() { todos = true; mostrar(); }, exemplos() { exemplos(); mostrar(true); }, limparEx() { limparExemplos(); if (!temNuvem()) Object.assign(maquina, { estado: null, visto: null, lista: [] }); catalogo = null; mostrar(true); toast('Exemplos apagados'); },
  baixar() { baixar(new Blob([JSON.stringify(db)], { type: 'application/json' }), `willabprint-copia-${iso()}.json`); },
  async sair() { await desligarAvisos().catch(() => {}); if (await sair()) { rascunho = {}; vit = null; ir('hoje'); } else toast('Sem conexão. Tente sair de novo quando a internet voltar.'); },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b); });
document.addEventListener('input', (e) => { if (e.target.closest('#fcalc')) { lerCalc(); saida(); } if (e.target.closest('#fcfg')) { if (/^[at]-/.test(e.target.id)) rascunho[e.target.id] = e.target.value; pintarAjustes(); } });
document.addEventListener('change', async (e) => { if (e.target.id === 'c-peca') { usarFonte(e.target.value); mostrar(); $('#c-peca').focus(); return; } if (e.target.id === 'c-kit') { kitAberto = e.target.checked; if (!kitAberto) calc.mesas = 1; mostrar(); $(kitAberto ? '#c-mesas' : '#c-kit').focus(); return; } if (e.target.id === 'c-arq') { if (e.target.files[0]) abrirArquivo(e.target.files[0]); return; } if (e.target.dataset.vaga) { const id = e.target.dataset.vaga, v = e.target.value; salvar('encaixes', { ...(achar('encaixes', id) || {}), id, filId: v, auto: false, del: false }); e.target.blur(); conferir(); mostrar(); toast(v ? `Vaga com ${achar('filamentos', v).nome}` : 'Vaga sem rolo definido'); return; }
  if (e.target.dataset.pref) { const p = Object.fromEntries($$('[data-pref]').map((x) => [x.dataset.pref, x.checked])); try { await preferir(p); sitAvisos.prefs = p; toast('Preferência salva'); } catch { e.target.checked = !e.target.checked; toast('Sem conexão. Tente de novo.'); } return; }
  if (e.target.dataset.peso) { const v = achar('vinculos', e.target.dataset.peso), g = Math.max(0, lerNumero(e.target.value)), i = maquina.lista.find((x) => x.id === v.id) || maquina.estado, us = rateio(i?.uso || v.uso, maq(), ''), n = Object.keys(us).map((k) => achar('filamentos', k)?.nome).filter(Boolean).join(' e '); salvar('vinculos', { ...v, g, uso: i?.uso || v.uso || null }); e.target.blur(); mostrar(); toast(!g ? (i?.arq?.g ? 'Vale o peso lido da impressora' : SOLTAS.includes(v.pedidoId) ? 'Sem desconto do estoque' : 'Vale a média do kit') : n ? `Desconta de ${n}` : 'Peso guardado. Falta dizer em Filamentos qual rolo está na vaga.'); return; }
  if (e.target.id !== 'restaurar') return; try { const d = JSON.parse(await e.target.files[0].text()); if (!d.cfg || !Array.isArray(d.pedidos)) throw 0; const antes = structuredClone(db); substituir(d); mostrar(); toast('Cópia restaurada', () => substituir(antes)); } catch { toast('Esse arquivo não é uma cópia deste site.'); } });
document.addEventListener('submit', async (e) => {
  e.preventDefault(); const id = e.target.id;
  if (id === 'fcfg') { const c = lerAjustes(); if (c.canais.some((x) => x.faixas.some((f) => f.pct + c.margem >= 95))) return toast('O lucro somado à comissão precisa ficar abaixo de 95%.'); c.feito = true; rascunho = {}; salvar('cfg', c); mostrar(); toast('Ajustes salvos'); }
  else if (id === 'fentrar') await enviarPorta(e.target);
  else if (dlg.contains(e.target)) { const erro = await salvarJanela(); if (erro) $('#j-erro').textContent = erro; else { dlg.close(); if (tela === 'estoque') conferir(); mostrar(); } }
});
dlg.addEventListener('input', () => { if ($('#j-erro')) $('#j-erro').textContent = ''; });
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
aoMudar((mudou) => { if (porta.modo === 'nova') return; if (!logado() || (mudou && !dlg.open && !document.activeElement?.matches('input,select'))) mostrar(); });
addEventListener('online', sincronizar); document.addEventListener('visibilitychange', () => { if (!document.hidden) { sincronizar(); olhar(); } });
async function olhar(rapido) {
  if (document.hidden || trancado()) return; const lista = JSON.stringify(maquina.lista), mudou = await lerMaquina(rapido === true); if (mudou) conferir();
  if (tela === 'ajustes') { if (mudou && !dlg.open) pintarImpressora(); return; }
  if (tela === 'hoje' && chaveVista === chaveMaq() && lista === JSON.stringify(maquina.lista)) { if (mudou) trocarNumeros(); return; }
  if ((mudou || chaveVista !== chaveMaq()) && !dlg.open && !document.activeElement?.matches('input,select')) mostrar();
}
let batida = 0; // com a impressora trabalhando e o Início aberto, olha a cada 4 segundos. Fora isso, a cada 12
const tique = () => { const e = maquina.estado, viva = e && (['imprimindo', 'pausada', 'preparando'].includes(e.situacao) || e.bico?.agora >= 50); if (++batida % 3 === 0 || (viva && tela === 'hoje')) olhar(batida % 3 !== 0); };
async function subirPendentes() { if (!temNuvem() || !logado()) return; for (const p of vivos('pecas')) if (p.arq && !p.arq.nuvem) { const f = await local(p.id); if (f && await enviar(p.id, f)) salvar('pecas', { ...achar('pecas', p.id), arq: { ...p.arq, nuvem: true } }); } }
setInterval(tique, 4000); setInterval(buscarAvisos, 6e4); document.addEventListener('visibilitychange', buscarAvisos); setTimeout(buscarAvisos, 1500);
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { if (e.data === 'aviso') { avisosEm = 0; buscarAvisos(); } });
if (location.hash === '#avisos') { history.replaceState(null, '', '/'); setTimeout(() => { if (!trancado() && !dlg.open) { avisosEm = 0; buscarAvisos().then(janelaAvisos); } }, 600); }
 setInterval(() => { if (!document.hidden) verAgente(); }, 4000);
if (location.hash === '#impressora') { tela = 'ajustes'; aba = 'impressora'; history.replaceState(null, '', '/'); }
if (/access_token=|error_code=/.test(location.hash)) { // voltou pelo link do e-mail
  const q = new URLSearchParams(location.hash.slice(1)); history.replaceState(null, '', '/');
  if (q.get('type') === 'recovery' && q.get('access_token')) Object.assign(porta, { modo: 'nova', link: { access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_in: +q.get('expires_in') || 3600 } });
  else if (q.get('error_code')) Object.assign(porta, { modo: 'esqueci', erro: 'Esse link já foi usado ou venceu. Peça outro.' });
}
mostrar(true); talvezApresentar(); sincronizar()?.then(() => { olhar(); subirPendentes(); });
if ('serviceWorker' in navigator && !window.PREVIA && isSecureContext) navigator.serviceWorker.register('/sw.js').catch(() => {});
