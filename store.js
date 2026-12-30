import { CFG_PADRAO, COLECOES, juntar } from './calc.js';
const CHAVE = 'camada:dados', SESSAO = 'camada:sessao';
const ler = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const gravar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
const vazio = () => ({ cfg: structuredClone(CFG_PADRAO), pecas: [], filamentos: [], pedidos: [], vinculos: [], encaixes: [] });

export const db = Object.assign(vazio(), ler(CHAVE) || {});
db.cfg = { ...structuredClone(CFG_PADRAO), ...db.cfg };
export const vivos = (k) => db[k].filter((x) => !x.del);
export const achar = (k, id) => db[k].find((x) => x.id === id);

let aviso = () => {}, timer, sessao = ler(SESSAO), rodando = null;
export const aoMudar = (f) => { aviso = f; };
export const nuvem = { url: (window.SUPABASE?.url || '').replace(/\/$/, ''), chave: window.SUPABASE?.key || '', estado: '' };
export const temNuvem = () => !!(nuvem.url && nuvem.chave);
export const logado = () => !!sessao;

function persistir() { const ok = gravar(CHAVE, db); if (temNuvem() && sessao) { clearTimeout(timer); timer = setTimeout(() => (rodando || Promise.resolve()).then(sincronizar), 1200); } return ok; }
export function salvar(k, obj) {
  const novo = { ...obj, id: obj.id || crypto.randomUUID(), u: Date.now() };
  if (k === 'cfg') db.cfg = { ...novo, id: 'cfg' };
  else { const i = db[k].findIndex((x) => x.id === novo.id); i < 0 ? db[k].push(novo) : (db[k][i] = novo); }
  novo.gravou = undefined; persistir(); return novo;
}
export function substituir(d) { Object.assign(db, juntar(vazio(), d)); db.cfg = { ...structuredClone(CFG_PADRAO), ...db.cfg, u: Date.now() }; for (const k of COLECOES) db[k].forEach((x) => { x.u = Date.now(); }); persistir(); }
export function limparExemplos() { for (const k of COLECOES) db[k] = db[k].filter((x) => !x.ex); persistir(); }

async function api(caminho, op = {}) {
  const r = await fetch(nuvem.url + caminho, { ...op, headers: { apikey: nuvem.chave, 'Content-Type': 'application/json', ...(sessao && !op.semToken ? { Authorization: `Bearer ${sessao.access_token}` } : {}), ...op.headers } });
  if (!r.ok) throw Object.assign(new Error('nuvem'), { status: r.status, codigo: (await r.json().catch(() => null))?.error_code });
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
function guardarSessao(s) { sessao = s && { access_token: s.access_token, refresh_token: s.refresh_token, vence: Date.now() + (s.expires_in - 60) * 1000, uid: s.user.id }; gravar(SESSAO, sessao); }
export const chamar = async (caminho, op) => { await renovar(); return api(caminho, op); };
let renovando = null;
export const sessaoAtual = () => sessao;
export function renovar() {
  if (!sessao || Date.now() <= sessao.vence) return Promise.resolve();
  return (renovando ||= api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', semToken: true, body: JSON.stringify({ refresh_token: sessao.refresh_token }) })
    .then(guardarSessao, (e) => { if (e.status >= 400 && e.status < 500) guardarSessao(null); throw e; }).finally(() => { renovando = null; }));
}
// O que o agente (programa no computador de casa) leu da impressora.
const MAQ = 'camada:maquina';
export const maquina = { estado: null, visto: null, lista: [], ...ler(MAQ) };
let listaEm = 0;
// rapido: busca só a situação. A lista de impressões vem a cada minuto ou quando muda a impressão.
export async function lerMaquina(rapido) {
  if (!temNuvem() || !sessao) return false;
  try {
    await renovar();
    const [m] = await api('/rest/v1/impressora?select=estado,visto'); let lista = maquina.lista;
    if (!rapido || (m?.estado?.id || null) !== (maquina.estado?.id || null) || Date.now() - listaEm > 6e4) { lista = await api('/rest/v1/impressoes?select=id,nome,inicio,fim,situacao,pct,uso,arq&order=inicio.desc&limit=200'); listaEm = Date.now(); }
    const antes = JSON.stringify(maquina); Object.assign(maquina, { estado: m?.estado || null, visto: m?.visto || null, lista }); gravar(MAQ, maquina);
    return antes !== JSON.stringify(maquina);
  } catch { return false; }
}
export async function entrar(email, password) {
  guardarSessao(await api('/auth/v1/token?grant_type=password', { method: 'POST', semToken: true, body: JSON.stringify({ email, password }) }));
  await sincronizar();
}
// Manda o link de nova senha. A nuvem responde igual quando o e-mail não existe, para não revelar quem tem conta.
export const pedirSenha = (email) => api(`/auth/v1/recover?redirect_to=${encodeURIComponent(location.origin + '/')}`, { method: 'POST', semToken: true, body: JSON.stringify({ email }) });
// r é a sessão que veio no link do e-mail. Só vira a sessão do painel depois que a senha nova foi aceita.
export async function criarSenha(r, password) {
  const user = await api('/auth/v1/user', { method: 'PUT', semToken: true, headers: { Authorization: `Bearer ${r.access_token}` }, body: JSON.stringify({ password }) });
  guardarSessao({ ...r, user }); await sincronizar();
}
export async function trocarSenha(atual, password) { // confere a senha atual entrando de novo com ela
  await renovar(); const email = (await api('/auth/v1/user')).email;
  try { guardarSessao(await api('/auth/v1/token?grant_type=password', { method: 'POST', semToken: true, body: JSON.stringify({ email, password: atual }) })); }
  catch (e) { throw Object.assign(e, { atual: e.status === 400 }); }
  await api('/auth/v1/user', { method: 'PUT', body: JSON.stringify({ password }) });
}
// Abre uma sessão só do agente. A senha confere aqui e não vai para ele.
export async function sessaoDoAgente(password) {
  await renovar(); const email = (await api('/auth/v1/user')).email;
  return (await api('/auth/v1/token?grant_type=password', { method: 'POST', semToken: true, body: JSON.stringify({ email, password }) })).refresh_token;
}
export async function sair() {
  await sincronizar(); if (nuvem.estado !== 'ok') return false;
  guardarSessao(null); Object.assign(db, vazio()); gravar(CHAVE, null); Object.assign(maquina, { estado: null, visto: null, lista: [] }); gravar(MAQ, null); return true;
}
export function sincronizar() {
  if (!temNuvem() || !sessao) return Promise.resolve();
  return (rodando ||= (async () => {
    try {
      await renovar();
      const [linha] = await api('/rest/v1/dados?select=doc');
      const antes = JSON.stringify(db);
      if (linha) Object.assign(db, juntar(db, linha.doc));
      gravar(CHAVE, db);
      const doc = { cfg: db.cfg }; for (const k of COLECOES) doc[k] = db[k].filter((x) => !x.ex);
      if (!linha || JSON.stringify(linha.doc) !== JSON.stringify(doc)) await api('/rest/v1/dados', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: sessao.uid, doc }) });
      nuvem.estado = 'ok'; aviso(antes !== JSON.stringify(db));
    } catch { nuvem.estado = 'falhou'; aviso(false); }
    finally { rodando = null; }
  })());
}
