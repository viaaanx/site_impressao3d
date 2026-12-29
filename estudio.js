// Telas Modelos (biblioteca com visualização 3D) e Posts (arte e legenda para o Instagram).
import { custo, preco, lerNumero } from './calc.js';
import { db, vivos, achar, salvar } from './store.js';
import { ler3mf } from './ler3mf.js';
import { guardar, pegar } from './arquivos.js';
import { abrirMalha } from './malha.js';
import { visor, fotografar } from './visor.js';
import { FORMATOS, ESTILOS, TIPOS, FRASES, desenhar, desenhoEPeca, grade, limpa, legenda } from './posts.js';
import { QUADROS, INICIO, abrirTimelapse, duracao, progresso, pintarReel, gerarReel } from './reel.js';
const CATS = ['Chaveiros', 'Decoração', 'Utilidades', 'Presentes', 'Moto', 'Peças técnicas'], AZUL = '#2F6FDE';
const reduzir = async (fonte, max, tipo = 'image/webp', q = .82) => { const e = Math.min(1, max / Math.max(fonte.width, fonte.height)), c = Object.assign(document.createElement('canvas'), { width: Math.round(fonte.width * e), height: Math.round(fonte.height * e) }), g = c.getContext('2d'); if (tipo === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(fonte, 0, 0, c.width, c.height); return tipo === 'image/webp' ? c.toDataURL(tipo, q) : new Promise((ok) => c.toBlob(ok, tipo, q)); };
export const miniatura = async (malha, png, cor) => { try { const f = malha ? fotografar(malha, cor, 640, 640) : png ? await createImageBitmap(new Blob([png], { type: 'image/png' })) : null; return f ? await reduzir(f, 320) : null; } catch { return null; } };

export function estudio({ $, $$, E, R, N, tempo, iso, dataBR, toast, mostrar, ir, baixar, usarPeca }) {
  let modelo = null, cat = '*', busca = '', v = null, vez = 0, lendo = false; // vez descarta carregamentos antigos
  let malhaDe = { id: null, malha: null };
  let post = { id: null, tipo: 'pronta', estilo: 'vitrine', formato: 'feed', cor: null, seg: 15, quadro: 'perto', desloc: .5 };
  let artes = [], pagina = 0, prontas = null, fonte = null, arqFonte = '', fotoFim = null, video = null, gerando = false, abortar = false;
  const direto = (p) => (p.g > 0 ? preco(custo(p, db.cfg).total, db.cfg.canais[0], db.cfg.margem) || 0 : 0);
  const porPeca = (p) => ({ g: p.g / Math.max(1, p.qtd), h: (p.h + p.m / 60) / Math.max(1, p.qtd) });
  const cores = () => [...new Map(vivos('filamentos').map((f) => [f.cor.toLowerCase(), f])).values()];
  const amostras = (at, acao) => { const l = cores(); if (!l.some((f) => f.cor.toLowerCase() === at.toLowerCase())) l.unshift({ cor: at, nome: 'Cor atual' }); return `<div class="amostras" role="group" aria-label="Cor da peça">${l.map((f) => `<button type="button" data-a="${acao}" data-cor="${E(f.cor)}" aria-pressed="${f.cor.toLowerCase() === at.toLowerCase()}" aria-label="${E(f.nome)}" title="${E(f.nome)}" style="background:${E(f.cor)}"></button>`).join('')}</div>`; };
  const corDe = (p) => p.cor || cores()[0]?.cor || AZUL;
  const figura = (p) => (p.fotos?.[0]?.mini || p.foto ? `<img class="${p.fotos?.[0] ? 'real' : ''}" src="${E(p.fotos?.[0]?.mini || p.foto)}" alt="">` : '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5 41 14v20L24 43 7 34V14zM7 14l17 9 17-9M24 23v20"/></svg>');
  async function malha(p) { if (malhaDe.id === p.id) return malhaDe.malha; const f = await pegar(p.id); if (!f) throw new Error('longe'); const m = await abrirMalha(f, p.arq.nome); malhaDe = { id: p.id, malha: m }; return m; }

  const bandeja = (p) => `<div class="bandeja">${(p.fotos || []).map((f, i) => `<span><img src="${E(f.mini)}" alt="Foto ${i + 1}"><button type="button" data-a="tirarFoto" data-id="${p.id}" data-k="${E(f.k)}" aria-label="Remover foto ${i + 1}">&times;</button></span>`).join('')}<label class="b vazado menor">${p.fotos?.length ? 'Adicionar' : 'Adicionar fotos'}<input type="file" class="fotos-de" data-id="${p.id}" accept="image/*" multiple hidden></label></div>`;
  async function receberFotos(id, arqs) {
    let ruins = 0, presas = 0; const livres = 8 - (achar('pecas', id).fotos?.length || 0), l = [...arqs].slice(0, Math.max(0, livres)); if (!l.length) return toast('Cabem 8 fotos por peça. Remova uma para trocar.');
    toast(l.length > 1 ? 'Guardando as fotos' : 'Guardando a foto');
    for (const f of l) try { const i = await createImageBitmap(f), b = await reduzir(i, 1920, 'image/jpeg', .88), lado = Math.min(i.width, i.height), q = Object.assign(document.createElement('canvas'), { width: 320, height: 320 }); q.getContext('2d').drawImage(i, (i.width - lado) / 2, (i.height - lado) / 2, lado, lado, 0, 0, 320, 320); const k = Math.random().toString(36).slice(2, 10), r = await guardar('foto-' + k, b); if (!r.aqui && !r.nuvem) { presas++; continue; } const p = achar('pecas', id); salvar('pecas', { ...p, fotos: [...(p.fotos || []), { k, mini: q.toDataURL('image/webp', .8), nuvem: r.nuvem }] }); } catch { ruins++; }
    mostrar(); toast(ruins ? 'Alguma foto não abriu. Use JPG ou PNG.' : presas ? 'Não coube neste aparelho.' : l.length < arqs.length ? 'Guardei as primeiras. Cabem 8 fotos por peça.' : l.length > 1 ? 'Fotos guardadas' : 'Foto guardada');
  }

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
    <div class="duas ficha3d"><section class="bloco palco"><div class="cena" id="cena"><p class="nota" id="m-aviso">${p.arq ? 'Abrindo o modelo' : 'Esta peça foi cadastrada sem arquivo.'}</p></div><div class="topo"><span id="m-cores">${amostras(corDe(p), 'corModelo')}</span><span class="nota" id="m-dica" hidden>Arraste para girar</span></div><div class="fotos"><h2>Fotos da peça pronta</h2>${bandeja(p)}</div></section>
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
  const seg = (nome, k, op) => `<fieldset class="seg"><legend>${nome}</legend><div>${Object.entries(op).map(([id, t]) => `<button type="button" data-a="opPost" data-k="${k}" data-v="${id}" aria-pressed="${String(post[k]) === id}">${Array.isArray(t) ? t[0] : t}</button>`).join('')}</div></fieldset>`;
  const impressa = (p) => vivos('pedidos').filter((o) => o.pecaId === p.id && ['Pronto', 'Entregue'].includes(o.status)).reduce((m, o) => Math.max(m, o.u || 0), 0);
  const arroba = () => db.cfg.arroba || 'willabprint', comFoto = () => vivos('pecas').filter((p) => p.fotos?.length);
  const situacao = (p) => (p.postEm ? [3, `Postada em ${dataBR(p.postEm)}`] : p.fotos?.length ? [0, 'Pronta para postar', 'bom'] : impressa(p) ? [1, 'Falta a foto', 'logo'] : [2, 'Sem foto']);
  const valor = () => { const n = lerNumero(post.preco); return n > 0 ? R(n) : ''; };
  const juntas = () => { const l = comFoto(), i = l.findIndex((p) => p.id === post.id); return (i > 0 ? [l[i], ...l.slice(0, i), ...l.slice(i + 1)] : l).slice(0, 4); };
  const textos = (p) => ({ nome: post.tipo === 'encomenda' ? 'Aceito encomendas' : p.nome, frase: FRASES[post.tipo], preco: post.tipo !== 'encomenda' && direto(p) ? R(direto(p)).replace(/[^\d,.]/g, '') : '' });
  function escolher(id, tipo = post.tipo) { const p = achar('pecas', id); post = { ...post, id, tipo, cor: corDe(p), vez: 0, mexeu: false }; Object.assign(post, textos(p)); pagina = 0; video = null; escrever(p); }
  function escrever(p = achar('pecas', post.id)) { const u = porPeca(p), h = post.tipo === 'timelapse' ? p.h + p.m / 60 : u.h; post.legenda = legenda({ nome: post.nome || p.nome, cat: p.cat, preco: valor(), tempo: h ? tempo(h) : '', gramas: u.g ? N(u.g) : '', tipo: post.tipo, vez: post.vez, seg: post.seg, outras: juntas().map((x) => x.nome) }); }
  const toque = () => matchMedia('(pointer:coarse)').matches && !!navigator.canShare;
  function botoes() {
    if (post.tipo === 'timelapse' ? !fonte : post.tipo === 'encomenda' ? !comFoto().length : !achar('pecas', post.id).fotos?.length) return post.tipo === 'timelapse' ? '<label class="b">Escolher vídeo<input type="file" class="t-video" accept=".avi,.mp4,.mov,video/*" hidden></label>' : `<label class="b">Adicionar fotos<input type="file" class="fotos-de" data-id="${post.id}" accept="image/*" multiple hidden></label>`;
    const v0 = post.tipo === 'timelapse', n = artes.length, oq = v0 ? 'vídeo' : n > 1 ? `${n} imagens` : 'imagem';
    if (v0 && !video) return gerando ? '<div class="gerando"><div class="barra"><i id="t-barra" style="width:0"></i></div><p class="nota" id="t-pct">Preparando o vídeo</p><button class="link" data-a="pararVideo">Cancelar</button></div>' : `<button class="b" data-a="gerarVideo">Gerar vídeo</button>`;
    return toque() ? `<button class="b" data-a="mandarPost">Compartilhar</button><button class="b vazado" data-a="baixarPost">Baixar ${oq}</button>` : `<button class="b" data-a="baixarPost">Baixar ${oq}</button><button class="b vazado" data-a="copiarPost">Copiar legenda</button>`;
  }
  const atualizarBotoes = () => { if ($('#t-botoes')) $('#t-botoes').innerHTML = botoes(); };
  function vPosts() {
    const l = vivos('pecas').sort((a, b) => situacao(a)[0] - situacao(b)[0] || impressa(b) - impressa(a) || a.nome.localeCompare(b.nome)), cab = '<div class="cab"><div><h1>Posts</h1><p>Transforme o que você imprimiu em conteúdo para o Instagram.</p></div></div>';
    if (!l.length) return `${cab}<section class="bloco vazio"><h2>Comece por uma peça</h2><p>Cadastre em Preço ou em Modelos o que você imprimiu. Depois é só colocar as fotos e o timelapse aqui.</p><div class="acoes"><button class="b" data-a="ir" data-t="modelos">Ir para Modelos</button></div></section>`;
    if (!l.some((p) => p.id === post.id)) escolher(l[0].id);
    const p = achar('pecas', post.id), t = post.tipo;
    const material = t === 'timelapse' ? `<h2>Timelapse da impressora</h2><div class="acoes"><label class="b ${fonte ? 'vazado' : ''} menor">${fonte ? 'Trocar vídeo' : 'Escolher vídeo'}<input type="file" class="t-video" accept=".avi,.mp4,.mov,video/*" hidden></label>${fonte ? `<span class="nota">${E(arqFonte)}</span>` : ''}</div>
      <details><summary>Onde encontro o timelapse?</summary><p>Ao mandar imprimir, deixe a opção Timelapse ligada. Quando terminar, baixe no Bambu Handy, em Timelapse, ou no Bambu Studio, em Device e MicroSD Card. Também dá para pegar direto do cartão: aqui abre o .avi da impressora.</p></details>
      ${fonte ? seg('Duração da impressão no vídeo', 'seg', { 8: '8 s', 15: '15 s', 25: '25 s' }) + seg('Enquadramento', 'quadro', QUADROS) : ''}<h2>Foto para a abertura e o final</h2>${bandeja(p)}`
      : t === 'encomenda' ? `<h2>Fotos</h2><p>Usa a primeira foto de até quatro peças. ${comFoto().length ? `Agora: ${juntas().map((x) => E(x.nome)).join(', ')}.` : 'Nenhuma peça tem foto ainda.'}</p>${bandeja(p)}`
      : `<h2>Fotos da peça pronta</h2>${bandeja(p)}${t === 'pronta' && p.fotos?.length > 1 ? '<p class="nota">Com mais de uma foto, o post vira carrossel.</p>' : ''}${t === 'desenho' && p.arq ? `<h2>Cor do desenho</h2>${amostras(post.cor, 'corPost')}` : ''}`;
    return `${cab}<div class="tipos" role="group" aria-label="Tipo de post">${Object.entries(TIPOS).map(([k, [n, d]]) => `<button data-a="tipoPost" data-v="${k}" aria-pressed="${k === t}"><b>${n}</b><span>${d}</span></button>`).join('')}</div>
    <ul class="fita" aria-label="Peças">${l.map((x) => { const [, tx, cl = ''] = situacao(x); return `<li><button data-a="pecaPost" data-id="${x.id}" aria-pressed="${x.id === p.id}"><span class="fig">${figura(x)}</span><span>${E(x.nome)}</span><small class="${cl}">${tx}</small></button></li>`; }).join('')}</ul>
    <div class="duas posts"><section class="bloco previa"><canvas id="arte" role="img" aria-label="Prévia do post"></canvas><div class="paginas" id="t-paginas" role="group" aria-label="Imagens do carrossel"></div><p class="nota" id="t-aviso"></p><div class="acoes" id="t-botoes"></div></section>
    <div class="col"><section class="bloco" id="fpost">${material}${t === 'pronta' ? seg('Estilo', 'estilo', ESTILOS) : ''}${t === 'timelapse' ? '' : seg('Formato', 'formato', FORMATOS)}</section>
    <section class="bloco form"><label class="campo largo"><span>Título</span><span class="cx"><input id="t-nome" maxlength="60" value="${E(post.nome)}"></span></label><label class="campo largo"><span>Frase</span><span class="cx"><input id="t-frase" maxlength="44" value="${E(post.frase)}"></span></label>
      <label class="campo"><span>Preço</span><span class="cx"><em class="antes">R$</em><input id="t-preco" inputmode="decimal" value="${E(post.preco)}" placeholder="sem preço"></span></label><label class="campo"><span>Perfil</span><span class="cx"><em class="antes">@</em><input id="t-arroba" maxlength="30" autocapitalize="off" value="${E(arroba())}"></span></label>
      <label class="campo largo"><span>Legenda</span><textarea id="t-legenda" rows="9">${E(post.legenda)}</textarea></label><div class="acoes largo"><button type="button" class="b vazado menor" data-a="outraLegenda">Outra legenda</button>${toque() || t === 'timelapse' && !video ? '<button type="button" class="link" data-a="copiarPost">Copiar legenda</button>' : ''}</div></section></div></div>`;
  }
  let gerar; const dados = () => ({ nome: post.nome || achar('pecas', post.id).nome, frase: post.frase, preco: valor(), arroba: arroba() });
  const opReel = () => { const p = achar('pecas', post.id), h = p.h + p.m / 60; return { ...dados(), w: fonte?.w, h: fonte?.h, seg: +post.seg, quadro: post.quadro, desloc: post.desloc, tempo: h ? tempo(h) : '' }; };
  const jpeg = (d) => new Promise((ok) => { const c = document.createElement('canvas'); d(c); c.toBlob(ok, 'image/jpeg', .94); });
  function pintar() {
    const t = $('#arte'); if (!t || post.tipo === 'timelapse') return; prontas = null; pagina = Math.min(pagina, Math.max(0, artes.length - 1)); artes[pagina]?.(t); clearTimeout(gerar); const l = artes, eu = vez;
    $('#t-paginas').innerHTML = artes.length > 1 ? artes.map((_, i) => `<button type="button" data-a="paginaPost" data-i="${i}" aria-pressed="${i === pagina}" aria-label="Imagem ${i + 1} de ${artes.length}">${i + 1}</button>`).join('') : '';
    gerar = setTimeout(async () => { const b = await Promise.all(l.map(jpeg)); if (eu === vez && l === artes) prontas = b; }, 250);
  }
  async function abrirFotos(p) { const r = []; for (const f of p.fotos || []) { const b = await pegar('foto-' + f.k); if (b) r.push(await createImageBitmap(b)); } return r; }
  async function montarPost() {
    const eu = ++vez, p = achar('pecas', post.id); if (!p) return; let aviso = ''; artes = []; atualizarBotoes();
    await Promise.all(['400', '500', '600'].map((w) => document.fonts.load(`${w} 40px Rubik`, 'Açã'))).catch(() => {}); if (eu !== vez) return;
    try {
      if (post.tipo === 'timelapse') return await montarReel(p, eu);
      if (post.tipo === 'encomenda') { const l = []; for (const x of juntas()) { const b = await pegar('foto-' + x.fotos[0].k); if (b) l.push({ el: await createImageBitmap(b), cheia: true }); } if (eu !== vez) return; if (!l.length) aviso = 'Adicione fotos das peças que você já imprimiu.'; artes = [(c) => grade(c, l.length ? l : [null], dados(), post.formato)]; }
      else {
        const fotos = (await abrirFotos(p)).map((el) => ({ el, cheia: true })); if (eu !== vez) return;
        if (post.tipo === 'pronta') {
          const u = porPeca(p), det = () => [p.dim && ['Tamanho', `${N(Math.max(...p.dim) / 10, 1)} cm`], u.h && ['Impressão', tempo(u.h)], u.g && ['Filamento', `${N(u.g)} g`]].filter(Boolean);
          if (!fotos.length) aviso = 'Adicione uma foto da peça pronta. Perto de uma janela, com fundo liso, já fica bom.';
          artes = [(c) => desenhar(c, { ...dados(), img: fotos[0], detalhes: det(), estilo: post.estilo, formato: post.formato }), ...fotos.slice(1).map((f) => (c) => limpa(c, f, arroba(), post.formato))];
        } else {
          let m = null; if (p.arq) try { m = await malha(p); } catch (x) { if (x.message !== 'grande') throw x; } if (eu !== vez) return; let des = null;
          if (m) { v = visor(document.createElement('canvas'), m, post.cor, { girar: false }); if (v) des = { el: v.foto(1200, 1200) }; } if (!des && p.foto) { const i = new Image(); i.src = p.foto; await i.decode(); if (eu !== vez) return; des = { el: i }; }
          aviso = !des ? 'Esta peça não tem modelo 3D. Adicione o projeto dela em Modelos.' : !fotos.length ? 'Falta a foto da peça pronta.' : v ? 'Arraste a imagem para os lados para girar o desenho.' : '';
          artes = [(c) => desenhoEPeca(c, des, fotos[0], dados(), post.formato)];
          if (v) { const t = $('#arte'); let a = null, pede = 0; t.classList.add('gira'); t.onpointerdown = (e) => { a = [e.clientX, e.clientY]; t.setPointerCapture(e.pointerId); }; t.onpointerup = t.onpointercancel = () => { a = null; }; t.onpointermove = (e) => { if (!a || !v) return; v.girar(e.clientX - a[0], e.clientY - a[1]); a = [e.clientX, e.clientY]; if (!pede) pede = requestAnimationFrame(() => { pede = 0; if (v) { des = { el: v.foto(1200, 1200) }; pintar(); } }); }; }
        }
      }
    } catch { aviso = 'O arquivo está em outro aparelho ou a internet caiu.'; }
    if (eu !== vez || !$('#arte')) return; $('#t-aviso').textContent = aviso; pintar(); atualizarBotoes();
  }
  async function montarReel(p, eu) {
    const t = $('#arte'); fotoFim = (await abrirFotos({ fotos: (p.fotos || []).slice(0, 1) }).catch(() => []))[0] || null; if (eu !== vez) return; atualizarBotoes();
    if (!fonte) { t.width = 1080; t.height = 1350; const g = t.getContext('2d'); g.fillStyle = '#143231'; g.fillRect(0, 0, 1080, 1350); g.fillStyle = '#fff'; g.font = '600 64px Rubik'; g.textAlign = 'center'; g.fillText('O vídeo aparece aqui', 540, 660); g.font = '400 40px Rubik'; g.fillStyle = '#C5D6D1'; g.fillText('Escolha o timelapse da impressão', 540, 730); $('#t-aviso').textContent = ''; return; }
    $('#t-aviso').textContent = video ? 'Vídeo pronto. Escolha a música dentro do Instagram.' : post.quadro === 'inteiro' ? '' : 'Arraste para os lados para centralizar a peça.';
    let el = await fonte.quadro(1), busca = false, t0 = performance.now(), a = null; if (eu !== vez) return; const parado = matchMedia('(prefers-reduced-motion: reduce)').matches;
    t.classList.add('gira'); t.onpointerdown = (e) => { if (gerando) return; a = e.clientX; t.setPointerCapture(e.pointerId); t0 = performance.now() - INICIO * 1000 - 200; }; t.onpointerup = t.onpointercancel = () => { a = null; }; t.onpointermove = (e) => { if (a == null) return; post.desloc = Math.max(0, Math.min(1, post.desloc - (e.clientX - a) / t.clientWidth)); a = e.clientX; perdeu(); };
    (function q() { if (eu !== vez || !t.isConnected) return; if (!gerando && !document.hidden) { const s = parado ? INICIO + post.seg / 2 : ((performance.now() - t0) / 1000) % duracao(+post.seg), f = fonte; if (!busca && f) { busca = true; f.quadro(progresso(s, +post.seg)).then((x) => { el = x; }).catch(() => {}).finally(() => { busca = false; }); } try { pintarReel(t, s, el, opReel(), fotoFim); } catch {} } requestAnimationFrame(q); })();
  }
  const perdeu = () => { if (video) { video = null; atualizarBotoes(); if ($('#t-aviso')) $('#t-aviso').textContent = 'Mudou alguma coisa. Gere o vídeo de novo.'; } };
  const copiar = async () => { try { await navigator.clipboard.writeText(post.legenda); return true; } catch { const x = $('#t-legenda'); x?.focus(); x?.select(); return false; } };
  const marcar = () => { for (const p of post.tipo === 'encomenda' ? [] : [achar('pecas', post.id)]) salvar('pecas', { ...p, postEm: iso() }); };
  const nomeArq = (i, n) => `${post.tipo}-${(post.nome || 'peca').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}${n > 1 ? `-${i + 1}` : ''}.${post.tipo === 'timelapse' ? 'mp4' : 'jpg'}`;
  const saida = async () => { const l = post.tipo === 'timelapse' ? [video] : prontas || await Promise.all(artes.map(jpeg)); return l.map((b, i) => new File([b], nomeArq(i, l.length), { type: b.type })); };

  document.addEventListener('change', async (e) => {
    const t = e.target, p = achar('pecas', modelo);
    if (t.id === 'm-arqs') { const l = [...t.files]; t.value = ''; receber(l); }
    else if (t.id === 'm-nome' && p) { const n = t.value.trim(); if (!n) { t.value = p.nome; return; } salvar('pecas', { ...p, nome: n }); $('h1').textContent = n; toast('Nome salvo'); }
    else if (t.id === 'm-cat' && p) { $('#m-nova').hidden = t.value !== '+'; if (t.value === '+') $('#m-catnova').focus(); else { salvar('pecas', { ...p, cat: t.value }); toast('Categoria salva'); } }
    else if (t.id === 'm-catnova' && p) { const n = t.value.trim(); if (n) { const ja = [...CATS, ...vivos('pecas').map((x) => x.cat || '')].find((c) => c.toLowerCase() === n.toLowerCase()); salvar('pecas', { ...p, cat: ja || n }); toast('Categoria salva'); const s = $('#m-cat'); if (![...s.options].some((o) => o.value === (ja || n))) s.add(new Option(n, n), s.options.length - 1); s.value = ja || n; $('#m-nova').hidden = true; } }
    else if (t.classList.contains('fotos-de') && t.files.length) { const l = [...t.files]; t.value = ''; receberFotos(t.dataset.id, l); }
    else if (t.classList.contains('t-video') && t.files[0]) { const f = t.files[0]; t.value = ''; toast('Abrindo o vídeo'); try { const n = await abrirTimelapse(f); fonte?.fechar(); fonte = n; arqFonte = f.name; video = null; mostrar(); toast('Timelapse carregado'); } catch { toast('Não consegui abrir esse vídeo. Use o .avi ou .mp4 da impressora.'); } }
    else if (t.id === 't-arroba') { const a = t.value.trim().replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._]/g, ''); if (a) salvar('cfg', { ...db.cfg, arroba: a }); t.value = arroba(); perdeu(); pintar(); }
  });
  document.addEventListener('input', (e) => {
    const t = e.target; if (t.id === 'm-busca') { busca = t.value; filtrar(); }
    if (t.id === 't-legenda') { post.legenda = t.value; post.mexeu = true; }
    if (['t-nome', 't-frase', 't-preco'].includes(t.id)) { post[t.id.slice(2)] = t.value; if (!post.mexeu && t.id !== 't-frase') { escrever(); $('#t-legenda').value = post.legenda; } perdeu(); pintar(); }
  });
  addEventListener('dragover', (e) => { if ($('.galeria,.vazio') && $('#m-arqs') && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('soltar'); } });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('soltar'); });
  addEventListener('drop', (e) => { if (!document.body.classList.contains('soltar')) return; e.preventDefault(); document.body.classList.remove('soltar'); receber(e.dataTransfer.files); });

  return {
    vModelos() { const p = modelo && achar('pecas', modelo); if (!p || p.del) modelo = null; return modelo ? vModelo(p) : vLista(); }, vPosts,
    montar(tela) { if (tela === 'modelos') { if (modelo) montarModelo(achar('pecas', modelo)); else filtrar(); } if (tela === 'posts' && $('#arte')) montarPost(); },
    desmontar() { vez++; abortar = true; v?.fechar(); v = null; clearTimeout(gerar); },
    aberto: (tela) => (tela === 'modelos' && !!modelo) || tela === 'posts' || lendo, inicio() { modelo = null; },
    acoes: {
      verModelo(b) { modelo = b.dataset.id; mostrar(true); scrollTo(0, 0); }, voltarModelos() { modelo = null; mostrar(true); },
      filtrar(b) { cat = b.dataset.c; $$('.chips button').forEach((x) => x.setAttribute('aria-pressed', x === b)); filtrar(); },
      async corModelo(b) { const p = achar('pecas', modelo); v?.cor(b.dataset.cor); $$('#m-cores button').forEach((x) => x.setAttribute('aria-pressed', x === b)); const foto = malhaDe.id === p.id && malhaDe.malha ? await miniatura(malhaDe.malha, null, b.dataset.cor) : p.foto; salvar('pecas', { ...achar('pecas', p.id), cor: b.dataset.cor, foto }); },
      apagarModelo(b) { const x = achar('pecas', b.dataset.id); modelo = null; salvar('pecas', { ...x, del: true }); mostrar(true); toast(`${x.nome} apagado`, () => salvar('pecas', { ...x })); },
      postModelo(b) { escolher(b.dataset.id); ir('posts'); }, pecaPost(b) { const s = $('.fita').scrollLeft; escolher(b.dataset.id); mostrar(); $('.fita').scrollLeft = s; $('.fita [aria-pressed=true]').focus({ preventScroll: true }); },
      tipoPost(b) { const s = $('.fita').scrollLeft; escolher(post.id, b.dataset.v); mostrar(); $('.fita').scrollLeft = s; $('.tipos [aria-pressed=true]').focus({ preventScroll: true }); },
      paginaPost(b) { pagina = +b.dataset.i; pintar(); $('#t-paginas [aria-pressed=true]').focus(); },
      tirarFoto(b) { const p = achar('pecas', b.dataset.id); salvar('pecas', { ...p, fotos: p.fotos.filter((f) => f.k !== b.dataset.k) }); video = null; mostrar(); toast('Foto removida', () => salvar('pecas', { ...achar('pecas', p.id), fotos: p.fotos })); },
      opPost(b) { const { k, v: x } = b.dataset; if (String(post[k]) === x) return; post[k] = k === 'seg' ? +x : x; $$('button', b.parentElement).forEach((y) => y.setAttribute('aria-pressed', y === b)); if (k === 'seg' && !post.mexeu) { escrever(); $('#t-legenda').value = post.legenda; } perdeu(); pintar(); },
      corPost(b) { post.cor = b.dataset.cor; const s = $('.fita').scrollLeft; mostrar(); $('.fita').scrollLeft = s; },
      async gerarVideo() {
        if (gerando || !fonte) return; gerando = true; abortar = false; const f = fonte; $$('#fpost button, #fpost input, #t-nome, #t-frase, #t-preco, #t-arroba').forEach((x) => { x.disabled = true; }); atualizarBotoes(); let erro = '', b = null;
        try { b = await gerarReel(f, opReel(), fotoFim, (k) => { if ($('#t-barra')) { $('#t-barra').style.width = `${k * 100}%`; $('#t-pct').textContent = `Gerando o vídeo, ${Math.round(k * 100)}%`; } }, () => abortar); } catch (x) { erro = x.message === 'codec' ? 'Este navegador não gera vídeo. Use o Chrome, o Edge ou um iPhone atualizado.' : 'Não deu para gerar o vídeo. Feche outros programas e tente de novo.'; }
        gerando = false; $$('#fpost button, #fpost input, #t-nome, #t-frase, #t-preco, #t-arroba').forEach((x) => { x.disabled = false; }); if (b) { video = b; if ($('#t-aviso')) $('#t-aviso').textContent = 'Vídeo pronto. Escolha a música dentro do Instagram.'; toast('Vídeo pronto'); } else if (erro) toast(erro); atualizarBotoes();
      },
      pararVideo() { abortar = true; },
      outraLegenda() { post.vez++; post.mexeu = false; escrever(); $('#t-legenda').value = post.legenda; },
      async copiarPost() { toast(await copiar() ? 'Legenda copiada' : 'Legenda selecionada. Copie com Ctrl+C.'); },
      async baixarPost() { const l = await saida(); for (const f of l) { baixar(f, f.name); if (l.length > 1) await new Promise((ok) => setTimeout(ok, 350)); } marcar(); toast(post.tipo === 'timelapse' ? 'Vídeo baixado' : l.length > 1 ? `${l.length} imagens baixadas` : 'Imagem baixada'); },
      async mandarPost() { const files = await saida(); if (!navigator.canShare?.({ files })) return this.baixarPost(); const c = copiar(); try { await navigator.share({ files }); marcar(); toast(await c ? 'Legenda copiada. É só colar no post.' : 'Copie a legenda e cole no post.'); } catch (x) { if (x.name !== 'AbortError') toast('Não abriu. Baixe e poste pelo Instagram.'); } },
    },
  };
}
