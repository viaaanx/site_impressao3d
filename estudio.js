// Telas Modelos (biblioteca com visualização 3D) e Posts (arte e legenda para o Instagram).
import { custo, preco, lerNumero } from './calc.js';
import { db, vivos, achar, salvar } from './store.js';
import { ler3mf } from './ler3mf.js';
import { guardar, pegar } from './arquivos.js';
import { abrirMalha } from './malha.js';
import { visor, fotografar } from './visor.js';
import { FORMATOS, ESTILOS, TIPOS, FRASES, desenhar, legenda } from './posts.js';
const CATS = ['Chaveiros', 'Decoração', 'Utilidades', 'Presentes', 'Moto', 'Peças técnicas'], AZUL = '#2F6FDE';
const reduzir = async (fonte, max, tipo = 'image/webp', q = .82) => { const e = Math.min(1, max / Math.max(fonte.width, fonte.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(fonte.width * e), height: Math.round(fonte.height * e) }), g = c.getContext('2d'); if (tipo === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(fonte, 0, 0, c.width, c.height); return tipo === 'image/webp' ? c.toDataURL(tipo, q) : new Promise((ok) => c.toBlob(ok, tipo, q)); };
export const miniatura = async (malha, png, cor) => { try { const f = malha ? fotografar(malha, cor, 640, 640) : png ? await createImageBitmap(new Blob([png], { type: 'image/png' })) : null; return f ? await reduzir(f, 320) : null; } catch { return null; } };

export function estudio({ $, $$, E, R, N, tempo, iso, dataBR, toast, mostrar, ir, baixar, usarPeca }) {
  let modelo = null, cat = '*', busca = '', v = null, vez = 0, lendo = false; // vez descarta carregamentos antigos
  let malhaDe = { id: null, malha: null };
  let post = { id: null, tipo: 'novo', estilo: 'vitrine', formato: 'feed', img: null, cor: null }, img = null, pronto = null;
  const direto = (p) => (p.g > 0 ? preco(custo(p, db.cfg).total, db.cfg.canais[0], db.cfg.margem) || 0 : 0);
  const porPeca = (p) => ({ g: p.g / Math.max(1, p.qtd), h: (p.h + p.m / 60) / Math.max(1, p.qtd) });
  const cores = () => [...new Map(vivos('filamentos').map((f) => [f.cor.toLowerCase(), f])).values()];
  const amostras = (at, acao) => { const l = cores(); if (!l.some((f) => f.cor.toLowerCase() === at.toLowerCase())) l.unshift({ cor: at, nome: 'Cor atual' }); return `<div class="amostras" role="group" aria-label="Cor da peça">${l.map((f) => `<button type="button" data-a="${acao}" data-cor="${E(f.cor)}" aria-pressed="${f.cor.toLowerCase() === at.toLowerCase()}" aria-label="${E(f.nome)}" title="${E(f.nome)}" style="background:${E(f.cor)}"></button>`).join('')}</div>`; };
  const corDe = (p) => p.cor || cores()[0]?.cor || AZUL;
  const figura = (p) => (p.foto ? `<img src="${E(p.foto)}" alt="">` : '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5 41 14v20L24 43 7 34V14zM7 14l17 9 17-9M24 23v20"/></svg>');
  async function malha(p) { if (malhaDe.id === p.id) return malhaDe.malha; const f = await pegar(p.id); if (!f) throw new Error('longe'); const m = await abrirMalha(f, p.arq.nome); malhaDe = { id: p.id, malha: m }; return m; }

  /* ---------- Modelos ---------- */
  function vLista() {
    const l = vivos('pecas').sort((a, b) => a.nome.localeCompare(b.nome)), usadas = [...new Set(l.map((p) => p.cat || ''))].sort((a, b) => (!a) - (!b) || a.localeCompare(b));
    if (!usadas.includes(cat) && cat !== '*') cat = '*';
    return `<div class="cab"><div><h1>Modelos</h1><p>${l.length ? `${l.length} ${l.length > 1 ? 'modelos guardados' : 'modelo guardado'}` : 'Seus arquivos de impressão, com visualização em 3D.'}</p></div><label class="b">Adicionar<input type="file" id="m-arqs" accept=".3mf,.stl" multiple hidden></label></div>
    ${l.length ? `<div class="filtros"><label class="cx"><input id="m-busca" type="search" placeholder="Buscar modelo" aria-label="Buscar modelo" value="${E(busca)}"></label>${usadas.length > 1 ? `<div class="chips" role="group" aria-label="Categorias">${['*', ...usadas].map((c) => `<button type="button" data-a="filtrar" data-c="${E(c)}" aria-pressed="${c === cat}">${c === '*' ? 'Todos' : E(c || 'Sem categoria')}</button>`).join('')}</div>` : ''}</div>
    <ul class="galeria">${l.map((p) => `<li data-c="${E(p.cat || '')}" data-n="${E(p.nome.toLowerCase())}"><button data-a="verModelo" data-id="${p.id}"><span class="fig">${figura(p)}</span><b>${E(p.nome)}</b><span>${direto(p) ? `${R(direto(p))} direto` : 'Falta peso e tempo'}</span></button></li>`).join('')}</ul><p class="nota" id="m-nada" hidden>Nenhum modelo encontrado.</p>`
    : '<section class="bloco vazio"><h2>Guarde o primeiro modelo</h2><p>Adicione um projeto .3mf do Bambu Studio ou um .stl. Dá para escolher vários de uma vez, ou arrastar para cá.</p></section>'}`;
  }
  function filtrar() { let n = 0; $$('.galeria li').forEach((x) => { const ok = (cat === '*' || x.dataset.c === cat) && x.dataset.n.includes(busca.toLowerCase().trim()); x.hidden = !ok; n += ok; }); if ($('#m-nada')) $('#m-nada').hidden = n > 0; }
  function vModelo(p) {
    const u = porPeca(p), todas = [...new Set([...CATS, ...vivos('pecas').map((x) => x.cat).filter(Boolean)])];
    const fato = (r, x) => `<div><dt>${r}</dt><dd>${x}</dd></div>`;
    return `<div class="cab"><div><button class="link volta" data-a="voltarModelos">Voltar para Modelos</button><h1>${E(p.nome)}</h1></div></div>
    <div class="duas ficha3d"><section class="bloco palco"><div class="cena" id="cena"><p class="nota" id="m-aviso">${p.arq ? 'Abrindo o modelo' : 'Esta peça foi cadastrada sem arquivo.'}</p></div><div class="topo"><span id="m-cores">${amostras(corDe(p), 'corModelo')}</span><span class="nota" id="m-dica" hidden>Arraste para girar</span></div></section>
    <div class="col"><section class="bloco form"><label class="campo largo"><span>Nome</span><span class="cx"><input id="m-nome" value="${E(p.nome)}" maxlength="60"></span></label>
      <label class="campo largo"><span>Categoria</span><span class="cx"><select id="m-cat"><option value="">Sem categoria</option>${todas.map((c) => `<option ${c === p.cat ? 'selected' : ''}>${E(c)}</option>`).join('')}<option value="+">Criar categoria</option></select></span></label>
      <label class="campo largo" id="m-nova" hidden><span>Nome da categoria</span><span class="cx"><input id="m-catnova" maxlength="24"></span></label>
      <dl class="fatos largo">${direto(p) ? fato('Preço direto', R(direto(p))) + fato('Filamento', `${N(u.g, 1)} g`) + fato('Tempo', tempo(u.h)) : ''}${p.dim ? fato('Tamanho', `${p.dim.map((x) => N(x / 10, 1)).join(' x ')} cm`) : ''}</dl>
      ${direto(p) ? '' : '<p class="nota">Para ter o preço, informe o peso e o tempo que aparecem no Bambu Studio depois de fatiar.</p>'}
      <div class="acoes largo"><button type="button" class="b" data-a="postModelo" data-id="${p.id}">Criar post</button><button type="button" class="b vazado" data-a="abrirPeca" data-id="${p.id}">${direto(p) ? 'Ver preço' : 'Calcular preço'}</button></div>
      <div class="acoes largo">${p.arq ? `<button type="button" class="link" data-a="baixarArq" data-id="${p.id}">Baixar arquivo</button>` : ''}<button type="button" class="link" data-a="apagarModelo" data-id="${p.id}">Apagar modelo</button></div></section></div></div>`;
  }
  async function montarModelo(p) {
    const eu = ++vez, aviso = (t) => { const x = $('#m-aviso'); if (eu === vez && x) x.textContent = t; };
    const semCena = (t) => { if (eu !== vez) return; if (p.foto) $('#cena').insertAdjacentHTML('afterbegin', `<img src="${E(p.foto)}" alt="Foto de ${E(p.nome)}">`); aviso(t); $('#m-cores').hidden = true; };
    if (!p.arq) return semCena('Esta peça foi cadastrada sem arquivo.');
    try {
      const m = await malha(p); if (eu !== vez) return;
      if (!m) return semCena('Este arquivo só tem a impressão pronta, sem o desenho 3D. No Bambu Studio, salve o projeto (.3mf) para girar a peça aqui.');
      const c = document.createElement('canvas'); c.tabIndex = 0; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${p.nome} em 3D. Use as setas para girar e mais ou menos para aproximar.`);
      $('#cena').replaceChildren(c); v = visor(c, m, corDe(p)); if (!v) return semCena('Este navegador não mostra modelos em 3D.'); $('#m-dica').hidden = false;
    } catch (x) { semCena(x.message === 'grande' ? 'Este modelo é detalhado demais para girar aqui. O arquivo está guardado.' : x.message === 'longe' || x.message === 'arquivo' || x instanceof TypeError ? 'O arquivo está em outro aparelho ou a internet caiu.' : 'Não consegui mostrar este arquivo em 3D. Ele continua guardado.'); }
  }
  async function receber(arqs) {
    const l = [...arqs].filter((f) => /\.(3mf|stl)$/i.test(f.name)); if (!l.length) return toast('Escolha arquivos .3mf ou .stl.'); if (lendo) return;
    lendo = true; let ult = null, ruins = 0, presos = 0;
    for (const [i, f] of l.entries()) {
      toast(l.length > 1 ? `Guardando ${i + 1} de ${l.length}` : 'Guardando o modelo');
      try {
        const d = /\.3mf$/i.test(f.name) ? await ler3mf(await f.arrayBuffer()) : null; let m = null; try { m = await abrirMalha(f, f.name); } catch (x) { if (x.message !== 'grande') throw x; }
        if (!m && /\.stl$/i.test(f.name) && f.size < 5e7) throw new Error('vazio');
        const cor = cores()[0]?.cor || AZUL, min = d ? Math.round(d.segundos / 60) : 0;
        const x = salvar('pecas', { nome: f.name.replace(/(\.gcode)?\.3mf$|\.stl$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 60) || 'Modelo', g: d ? Math.round(d.gramas * 10) / 10 : 0, h: Math.floor(min / 60), m: min % 60, qtd: d?.objetos || 1, manual: 10, extras: 0, cat: cat === '*' ? '' : cat, cor, foto: await miniatura(m, d?.png, cor), dim: m?.dim.map((k) => Math.round(k * 10) / 10) || null, arq: { nome: f.name } });
        const r = await guardar(x.id, f); if (r.nuvem) salvar('pecas', { ...achar('pecas', x.id), arq: { ...x.arq, nuvem: true } }); if (!r.aqui && !r.nuvem) presos++; malhaDe = { id: x.id, malha: m }; ult = x.id;
      } catch { ruins++; }
    }
    lendo = false; if (l.length === 1 && ult) modelo = ult; mostrar(true);
    toast(ruins ? (l.length === 1 ? 'Não consegui ler esse arquivo. Use um .3mf do Bambu Studio ou um .stl.' : `${l.length - ruins} guardados. ${ruins} não deu para ler.`) : presos ? 'Modelo guardado, mas o arquivo não coube neste aparelho.' : l.length > 1 ? `${l.length} modelos guardados` : 'Modelo guardado');
  }

  /* ---------- Posts ---------- */
  const seg = (nome, k, op) => `<fieldset class="seg"><legend>${nome}</legend><div>${Object.entries(op).map(([id, t]) => `<button type="button" data-a="opPost" data-k="${k}" data-v="${id}" aria-pressed="${post[k] === id}">${Array.isArray(t) ? t[0] : t}</button>`).join('')}</div></fieldset>`;
  const ultima = (p) => vivos('pedidos').filter((o) => o.pecaId === p.id && ['Pronto', 'Entregue'].includes(o.status)).reduce((m, o) => Math.max(m, o.u || 0), 0);
  const arroba = () => db.cfg.arroba || 'willabprint';
  function escolher(id) { const p = achar('pecas', id); post = { ...post, id, nome: p.nome, frase: FRASES[post.tipo], preco: direto(p) ? R(direto(p)).replace(/[^\d,.]/g, '') : '', cor: corDe(p), img: p.fotoReal ? 'foto' : '3d', vez: 0, mexeu: false }; escrever(p); }
  const valor = () => { const n = lerNumero(post.preco); return n > 0 ? R(n) : ''; };
  function escrever(p = achar('pecas', post.id)) { const u = porPeca(p); post.legenda = legenda({ nome: post.nome || p.nome, cat: p.cat, preco: valor(), tempo: u.h ? tempo(u.h) : '', gramas: u.g ? N(u.g) : '', tipo: post.tipo, vez: post.vez }); }
  function vPosts() {
    const l = vivos('pecas').sort((a, b) => ultima(b) - ultima(a) || (b.u || 0) - (a.u || 0));
    if (!l.length) return '<div class="cab"><div><h1>Posts</h1><p>Imagem e legenda prontas para o Instagram.</p></div></div><section class="bloco vazio"><h2>Falta um modelo</h2><p>Guarde uma peça em Modelos e ela aparece aqui para virar post.</p><div class="acoes"><button class="b" data-a="ir" data-t="modelos">Ir para Modelos</button></div></section>';
    if (!l.some((p) => p.id === post.id)) escolher(l[0].id);
    const p = achar('pecas', post.id), toque = matchMedia('(pointer:coarse)').matches && !!navigator.canShare;
    return `<div class="cab"><div><h1>Posts</h1><p>Escolha uma peça e leve a imagem e a legenda para o Instagram.</p></div></div>
    <ul class="fita" aria-label="Peças">${l.map((x) => `<li><button data-a="pecaPost" data-id="${x.id}" aria-pressed="${x.id === p.id}"><span class="fig">${figura(x)}</span><span>${E(x.nome)}</span></button></li>`).join('')}</ul>
    <div class="duas posts"><section class="bloco previa"><canvas id="arte" class="f-${post.formato}" role="img" aria-label="Prévia do post"></canvas><p class="nota" id="t-aviso"></p>
      <div class="acoes">${toque ? '<button class="b" data-a="mandarPost">Compartilhar</button><button class="b vazado" data-a="baixarPost">Baixar imagem</button>' : '<button class="b" data-a="baixarPost">Baixar imagem</button><button class="b vazado" data-a="copiarPost">Copiar legenda</button>'}</div>${p.postEm ? `<p class="nota">Último post desta peça: ${dataBR(p.postEm)}.</p>` : ''}</section>
    <div class="col"><section class="bloco" id="fpost">${seg('Assunto', 'tipo', TIPOS)}${seg('Estilo', 'estilo', ESTILOS)}${seg('Formato', 'formato', FORMATOS)}${seg('Imagem', 'img', { '3d': 'Modelo 3D', foto: 'Foto da peça' })}
      <div id="t-img">${post.img === 'foto' ? `<label class="b vazado menor">${p.fotoReal ? 'Trocar foto' : 'Escolher foto'}<input type="file" id="t-foto" accept="image/*" hidden></label>` : p.arq ? amostras(post.cor, 'corPost') : ''}</div></section>
    <section class="bloco form"><label class="campo largo"><span>Título</span><span class="cx"><input id="t-nome" maxlength="60" value="${E(post.nome)}"></span></label><label class="campo largo"><span>Frase</span><span class="cx"><input id="t-frase" maxlength="44" value="${E(post.frase)}"></span></label>
      <label class="campo"><span>Preço</span><span class="cx"><em class="antes">R$</em><input id="t-preco" inputmode="decimal" value="${E(post.preco)}" placeholder="sem preço"></span></label><label class="campo"><span>Perfil</span><span class="cx"><em class="antes">@</em><input id="t-arroba" maxlength="30" autocapitalize="off" value="${E(arroba())}"></span></label>
      <label class="campo largo"><span>Legenda</span><textarea id="t-legenda" rows="9">${E(post.legenda)}</textarea></label><div class="acoes largo"><button type="button" class="b vazado menor" data-a="outraLegenda">Outra legenda</button>${toque ? '<button type="button" class="link" data-a="copiarPost">Copiar legenda</button>' : ''}</div></section></div></div>`;
  }
  let gerar; function pintar() {
    const t = $('#arte'), p = achar('pecas', post.id); if (!t || !p) return; pronto = null; const u = porPeca(p);
    const detalhes = [p.dim && ['Tamanho', `${N(Math.max(...p.dim) / 10, 1)} cm`], u.h && ['Impressão', tempo(u.h)], u.g && ['Filamento', `${N(u.g)} g`]].filter(Boolean);
    desenhar(t, { img, nome: post.nome || p.nome, preco: valor(), arroba: arroba(), detalhes, estilo: post.estilo, formato: post.formato, frase: post.frase }); t.className = `f-${post.formato}${v ? ' gira' : ''}`;
    clearTimeout(gerar); gerar = setTimeout(() => t.toBlob((b) => { pronto = b; }, 'image/jpeg', .94), 200);
  }
  async function montarPost() {
    const eu = ++vez, p = achar('pecas', post.id); if (!p) return; img = null; let aviso = '';
    await Promise.all(['400', '500', '600'].map((w) => document.fonts.load(`${w} 40px Rubik`, 'Açã'))).catch(() => {}); if (eu !== vez) return; pintar();
    try {
      if (post.img === 'foto') { if (p.fotoReal) { const f = await pegar('foto-' + p.id); if (!f) throw new Error('longe'); const el = await createImageBitmap(f); if (eu !== vez) return; img = { el, cheia: true }; } else aviso = 'Escolha uma foto da peça pronta. Costuma chamar mais atenção que o modelo 3D.'; }
      else {
        let m = null; if (p.arq) try { m = await malha(p); } catch (x) { if (x.message !== 'grande') throw x; } if (eu !== vez) return;
        if (m) { v = visor(document.createElement('canvas'), m, post.cor, { girar: false }); if (v) { img = { el: v.foto(1300, 1300) }; aviso = 'Arraste a imagem para os lados para girar a peça.'; } }
        if (!img && p.foto) { const i = new Image(); i.src = p.foto; await i.decode(); if (eu !== vez) return; img = { el: i }; aviso = 'Esta é a miniatura do arquivo. Uma foto da peça pronta fica mais nítida.'; }
        if (!img) aviso = 'Esta peça não tem modelo 3D. Use uma foto dela em Foto da peça.';
      }
    } catch { aviso = 'A imagem está em outro aparelho ou a internet caiu.'; }
    if (eu !== vez || !$('#arte')) return; $('#t-aviso').textContent = aviso; pintar();
    const t = $('#arte'); if (!v) return; let a = null, pede = 0;
    t.onpointerdown = (e) => { a = [e.clientX, e.clientY]; t.setPointerCapture(e.pointerId); }; t.onpointerup = t.onpointercancel = () => { a = null; };
    t.onpointermove = (e) => { if (!a || !v) return; v.girar(e.clientX - a[0], e.clientY - a[1]); a = [e.clientX, e.clientY]; if (!pede) pede = requestAnimationFrame(() => { pede = 0; if (v) { img = { el: v.foto(1300, 1300) }; pintar(); } }); };
  }
  const copiar = async () => { try { await navigator.clipboard.writeText(post.legenda); return true; } catch { const x = $('#t-legenda'); x?.focus(); x?.select(); return false; } };
  const marcar = () => { const p = achar('pecas', post.id); salvar('pecas', { ...p, postEm: iso() }); };
  const nomeArq = () => `post-${(post.nome || 'peca').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${post.formato}.jpg`;
  const imagemPronta = () => pronto || new Promise((ok) => $('#arte').toBlob(ok, 'image/jpeg', .94));

  document.addEventListener('change', async (e) => {
    const t = e.target, p = achar('pecas', modelo);
    if (t.id === 'm-arqs') { const l = [...t.files]; t.value = ''; receber(l); }
    else if (t.id === 'm-nome' && p) { const n = t.value.trim(); if (!n) { t.value = p.nome; return; } salvar('pecas', { ...p, nome: n }); $('h1').textContent = n; toast('Nome salvo'); }
    else if (t.id === 'm-cat' && p) { $('#m-nova').hidden = t.value !== '+'; if (t.value === '+') $('#m-catnova').focus(); else { salvar('pecas', { ...p, cat: t.value }); toast('Categoria salva'); } }
    else if (t.id === 'm-catnova' && p) { const n = t.value.trim(); if (n) { const ja = [...CATS, ...vivos('pecas').map((x) => x.cat || '')].find((c) => c.toLowerCase() === n.toLowerCase()); salvar('pecas', { ...p, cat: ja || n }); toast('Categoria salva'); const s = $('#m-cat'); if (![...s.options].some((o) => o.value === (ja || n))) s.add(new Option(n, n), s.options.length - 1); s.value = ja || n; $('#m-nova').hidden = true; } }
    else if (t.id === 't-foto' && t.files[0]) { const q = achar('pecas', post.id); try { const b = await reduzir(await createImageBitmap(t.files[0]), 1800, 'image/jpeg', .88), r = await guardar('foto-' + q.id, b); if (!r.aqui && !r.nuvem) return toast('A foto não coube neste aparelho.'); salvar('pecas', { ...achar('pecas', q.id), fotoReal: { nuvem: r.nuvem } }); mostrar(); } catch { toast('Não consegui abrir essa foto. Use uma imagem JPG ou PNG.'); } }
    else if (t.id === 't-arroba') { const a = t.value.trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._]/g, ''); if (a) salvar('cfg', { ...db.cfg, arroba: a }); t.value = arroba(); pintar(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target; if (t.id === 'm-busca') { busca = t.value; filtrar(); }
    if (t.id === 't-legenda') { post.legenda = t.value; post.mexeu = true; }
    if (['t-nome', 't-frase', 't-preco'].includes(t.id)) { post[t.id.slice(2)] = t.value; if (!post.mexeu && t.id !== 't-frase') { escrever(); $('#t-legenda').value = post.legenda; } pintar(); }
  });
  addEventListener('dragover', (e) => { if ($('.galeria,.vazio') && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('soltar'); } });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('soltar'); });
  addEventListener('drop', (e) => { if (!document.body.classList.contains('soltar')) return; e.preventDefault(); document.body.classList.remove('soltar'); receber(e.dataTransfer.files); });

  return {
    vModelos() { const p = modelo && achar('pecas', modelo); if (!p || p.del) modelo = null; return modelo ? vModelo(p) : vLista(); }, vPosts,
    montar(tela) { if (tela === 'modelos') { if (modelo) montarModelo(achar('pecas', modelo)); else filtrar(); } if (tela === 'posts' && $('#arte')) montarPost(); },
    desmontar() { vez++; v?.fechar(); v = null; clearTimeout(gerar); },
    aberto: (tela) => (tela === 'modelos' && !!modelo) || tela === 'posts' || lendo, inicio() { modelo = null; },
    acoes: {
      verModelo(b) { modelo = b.dataset.id; mostrar(true); scrollTo(0, 0); }, voltarModelos() { modelo = null; mostrar(true); },
      filtrar(b) { cat = b.dataset.c; $$('.chips button').forEach((x) => x.setAttribute('aria-pressed', x === b)); filtrar(); },
      async corModelo(b) { const p = achar('pecas', modelo); v?.cor(b.dataset.cor); $$('#m-cores button').forEach((x) => x.setAttribute('aria-pressed', x === b)); const foto = malhaDe.id === p.id && malhaDe.malha ? await miniatura(malhaDe.malha, null, b.dataset.cor) : p.foto; salvar('pecas', { ...achar('pecas', p.id), cor: b.dataset.cor, foto }); },
      apagarModelo(b) { const x = achar('pecas', b.dataset.id); modelo = null; salvar('pecas', { ...x, del: true }); mostrar(true); toast(`${x.nome} apagado`, () => salvar('pecas', { ...x })); },
      postModelo(b) { escolher(b.dataset.id); ir('posts'); }, pecaPost(b) { const s = $('.fita').scrollLeft; escolher(b.dataset.id); mostrar(); $('.fita').scrollLeft = s; $('.fita [aria-pressed=true]').focus({ preventScroll: true }); },
      opPost(b) {
        const { k, v: x } = b.dataset; if (post[k] === x) return; post[k] = x; $$('button', b.parentElement).forEach((y) => y.setAttribute('aria-pressed', y === b));
        if (k === 'img') { const s = $('.fita').scrollLeft; mostrar(); $('.fita').scrollLeft = s; $(`[data-k=img][data-v="${x}"]`).focus({ preventScroll: true }); return; }
        if (k === 'tipo') { if (Object.values(FRASES).includes(post.frase)) { post.frase = FRASES[x]; $('#t-frase').value = post.frase; } if (!post.mexeu) { escrever(); $('#t-legenda').value = post.legenda; } } pintar();
      },
      corPost(b) { post.cor = b.dataset.cor; $$('#t-img button').forEach((x) => x.setAttribute('aria-pressed', x === b)); if (v) { v.cor(post.cor); img = { el: v.foto(1300, 1300) }; pintar(); } },
      outraLegenda() { post.vez++; post.mexeu = false; escrever(); $('#t-legenda').value = post.legenda; },
      async copiarPost() { toast(await copiar() ? 'Legenda copiada' : 'Legenda selecionada. Copie com Ctrl+C.'); },
      async baixarPost() { baixar(await imagemPronta(), nomeArq()); marcar(); toast('Imagem baixada'); },
      async mandarPost() { const b = pronto || await imagemPronta(), f = new File([b], nomeArq(), { type: 'image/jpeg' }); if (!navigator.canShare?.({ files: [f] })) return this.baixarPost(); const c = copiar(); try { await navigator.share({ files: [f] }); marcar(); toast(await c ? 'Legenda copiada. É só colar no post.' : 'Copie a legenda e cole no post.'); } catch (x) { if (x.name !== 'AbortError') toast('Não abriu. Baixe a imagem e poste pelo Instagram.'); } },
    },
  };
}
