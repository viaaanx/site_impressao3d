// Página pública do catálogo. Só lê o que está publicado, sem login.
import { marca } from './art.js';
const LOJA = 'willabprint', { url, key } = window.SUPABASE || {}, $ = (s) => document.querySelector(s);
const E = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const R = (v) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v).replace(/\s/g, '\u00a0');
const ZAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1.2-4A8 8 0 1 1 8 18.8z"/><path d="M8.5 11.5h7M8.5 8.5h7"/></svg>';
const ler = async (c) => { const r = await fetch(`${url}/rest/v1/${c}`, { headers: { apikey: key } }); if (!r.ok) throw new Error(r.status); return r.json(); };
const img = (f, p) => (/^[a-z0-9-]+\/[a-z0-9-]+\.jpg$/.test(f) ? `${url}/storage/v1/object/public/vitrine/${p ? f.replace('.jpg', '-p.jpg') : f}` : '');
const cor = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#fff');
let loja = { instagram: LOJA, whatsapp: '' }, itens = [], tipo = '', dlg = $('#peca'), tt;
$('#logo').innerHTML = marca();
function recado(t) { const x = $('#recado'); (dlg.open ? dlg : document.body).append(x); x.textContent = t; x.className = 'on'; clearTimeout(tt); tt = setTimeout(() => { x.className = ''; }, 4200); }
// Com WhatsApp cadastrado a mensagem vai pronta. Sem ele, abre o direct e deixa a mensagem copiada.
const link = (msg) => (loja.whatsapp ? `https://wa.me/${loja.whatsapp}?text=${encodeURIComponent(msg)}` : `https://ig.me/m/${encodeURIComponent(loja.instagram || LOJA)}`);
const botao = (msg, t, cl = '') => `<a class="b ${cl}" href="${E(link(msg))}" target="_blank" rel="noopener" data-msg="${E(msg)}">${ZAP}${t} ${loja.whatsapp ? 'no WhatsApp' : 'no direct'}</a>`;
function contatos() {
  if (loja.nome) $('h1').textContent = loja.nome; if (loja.frase) $('#frase').textContent = loja.frase;
  $('#falar').innerHTML = botao('Oi! Vi o catálogo da Willab Print.', 'Falar'); $('#falar2').innerHTML = botao('Oi! Queria uma peça sob medida.', 'Pedir');
}
const preco = (x) => (x.preco ? `<span class="valor">${R(x.preco)}</span>` : '<span class="valor sob">Preço sob consulta</span>');
function grade() {
  const tipos = [...new Set(itens.map((x) => x.categoria).filter(Boolean))], f = $('#filtros'); f.hidden = tipos.length < 2; if (!tipos.includes(tipo)) tipo = '';
  f.innerHTML = ['', ...tipos].map((t) => `<button type="button" data-tipo="${E(t)}" aria-pressed="${t === tipo}">${E(t || 'Tudo')}</button>`).join('');
  const l = itens.filter((x) => !tipo || x.categoria === tipo);
  $('#grade').innerHTML = l.length ? l.map((x, i) => `<li><button type="button" class="item" data-id="${E(x.id)}"><span class="quadro"><img src="${E(img(x.fotos[0], true))}" alt="" ${i > 3 ? 'loading="lazy"' : ''} decoding="async">${x.pronta ? '<span class="selo">Pronta entrega</span>' : ''}</span><span class="txt"><b>${E(x.nome)}</b>${preco(x)}</span></button></li>`).join('') : '<li class="nada"><h2>O catálogo está sendo montado</h2><p>As primeiras peças chegam logo. Enquanto isso, chama que a gente conversa.</p></li>';
}
function abrir(id) {
  const x = itens.find((y) => y.id === id); if (!x) return; const n = x.fotos.length; document.body.append($('#recado'));
  dlg.innerHTML = `<button type="button" class="fechar">Fechar</button><div class="fotos"><div class="trilho" ${n > 1 ? 'tabindex="0" role="group" aria-label="Fotos, deslize para o lado"' : ''}>${x.fotos.map((f, i) => `<img src="${E(img(f))}" alt="${E(x.nome)}${n > 1 ? `, foto ${i + 1} de ${n}` : ''}" ${i ? 'loading="lazy"' : ''}>`).join('')}</div>${n > 1 ? `<span class="conta" aria-hidden="true">1 de ${n}</span>` : ''}</div>
    <div class="ver">${x.pronta ? '<span class="selo">Pronta entrega</span>' : ''}<h2 id="p-nome">${E(x.nome)}</h2>${preco(x)}${x.descricao ? `<p class="desc">${E(x.descricao)}</p>` : ''}${x.tamanho ? `<dl><dt>Tamanho</dt><dd>${E(x.tamanho)}</dd></dl>` : ''}
    ${x.cores?.length ? `<fieldset><legend>${x.cores.length > 1 ? 'Escolha a cor' : 'Cor'}</legend><div class="cores">${x.cores.map((c, i) => `<label><input type="radio" name="cor" value="${E(c.nome)}" ${i ? '' : 'checked'}><span><i style="background:${cor(c.cor)}"></i>${E(c.nome)}</span></label>`).join('')}</div></fieldset>` : ''}
    <p class="acoes" id="pedir"></p></div>`;
  const pedir = () => { const c = dlg.querySelector('[name=cor]:checked')?.value; $('#pedir').innerHTML = `${botao(`Oi! Vi no catálogo e quero: ${x.nome}${c ? `, cor ${c}` : ''}${x.preco ? ` (${R(x.preco)})` : ''}.\n${location.origin}${location.pathname}#${x.id}`, 'Pedir')}<button type="button" class="b vazado" data-enviar>Compartilhar</button>`; }; pedir(); dlg.onchange = pedir;
  const t = dlg.querySelector('.trilho'); t.onscroll = () => { const c = dlg.querySelector('.conta'); if (c) c.textContent = `${Math.round(t.scrollLeft / t.clientWidth) + 1} de ${n}`; };
  if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; document.documentElement.style.overflow = 'hidden';
}
// O endereço guarda a peça aberta: o botão Voltar do celular fecha, e o link abre direto nela.
const rota = () => { const id = location.hash.slice(1); if (id && itens.some((x) => x.id === id)) abrir(id); else if (dlg.open) dlg.close(); };
const fechar = () => { if (history.state?.dentro) history.back(); else { history.replaceState(null, '', location.pathname); rota(); } };
addEventListener('popstate', rota); addEventListener('hashchange', rota);
dlg.addEventListener('close', () => { document.documentElement.style.overflow = ''; document.body.append($('#recado')); }); dlg.addEventListener('cancel', (e) => { e.preventDefault(); fechar(); });
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-id]'), t = e.target.closest('[data-tipo]'), a = e.target.closest('a[data-msg]');
  if (b) { history.pushState({ dentro: true }, '', `#${b.dataset.id}`); rota(); }
  else if (t) { tipo = t.dataset.tipo; grade(); [...document.querySelectorAll('[data-tipo]')].find((x) => x.dataset.tipo === tipo)?.focus(); }
  else if (a && !loja.whatsapp) { navigator.clipboard?.writeText(a.dataset.msg).then(() => recado('Mensagem copiada. É só colar no direct.'), () => {}); }
  else if (e.target.closest('.fechar') || e.target === dlg) fechar();
  else if (e.target.closest('[data-enviar]')) { const u = location.href, n = $('#p-nome').textContent; try { if (navigator.share) await navigator.share({ title: n, url: u }); else { await navigator.clipboard.writeText(u); recado('Link copiado.'); } } catch {} }
});
const espera = (v) => ['#falar', '#falar2'].forEach((q) => { $(q).style.visibility = v ? 'hidden' : ''; }); // o botão só aparece quando já se sabe o contato certo
contatos(); espera(true);
try {
  const [[l], i] = await Promise.all([ler(`loja?slug=eq.${LOJA}&select=nome,frase,whatsapp,instagram`), ler(`vitrine?loja=eq.${LOJA}&select=id,nome,descricao,preco,categoria,tamanho,cores,fotos,pronta&order=ordem,criado.desc`)]);
  if (l) loja = l; itens = i; contatos(); grade(); rota();
} catch { $('#grade').innerHTML = '<li class="nada"><h2>Não deu para carregar as peças</h2><p>Confira a internet e tente de novo.</p><button type="button" class="b" onclick="location.reload()">Tentar de novo</button></li>'; }
espera(false);
