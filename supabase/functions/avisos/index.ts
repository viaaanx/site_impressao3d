// Guarda os avisos e manda a notificação para os aparelhos da conta. Quem chama é o agente da impressora ou o painel, com a sessão da própria conta.
import { novaChave, cifrar, assinar, permitido } from './push.js';
import { resta } from './calc.js';
const BASE = Deno.env.get('SUPABASE_URL'), MESTRA = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), SITE = 'https://willabprint.vercel.app', TIPOS = ['inicio', 'impressao', 'filamento', 'sistema'];
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, prefer', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const dizer = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const rest = async (caminho, chave, token, op = {}) => {
  const r = await fetch(`${BASE}/rest/v1/${caminho}`, { ...op, headers: { apikey: chave, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...op.headers } });
  if (!r.ok) throw new Error(`banco ${r.status}`); const t = await r.text(); return t ? JSON.parse(t) : null;
};
async function chaveDoServidor() {
  const ler = async () => (await rest('avisos_chave?id=eq.1&select=publica,privada', MESTRA, MESTRA))[0]; const c = await ler(); if (c) return c;
  await rest('avisos_chave', MESTRA, MESTRA, { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates' }, body: JSON.stringify({ id: 1, ...await novaChave() }) }); return ler();
}
const N = (n) => Math.round(n).toLocaleString('pt-BR');
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, ''), api = req.headers.get('apikey') || '';
  try {
    const u = token && await fetch(`${BASE}/auth/v1/user`, { headers: { apikey: api, Authorization: `Bearer ${token}` } }); if (!u || !u.ok) return dizer({ erro: 'sessao' }, 401);
    const { id: user_id } = await u.json(), p = await req.json(), db = (c, op) => rest(c, api, token, op);
    if (p.acao === 'chave') return dizer({ publica: (await chaveDoServidor()).publica });
    let novos = [];
    if (p.acao === 'teste') novos = [{ id: 'teste', tipo: 'teste', titulo: 'Notificações ligadas', texto: 'É assim que os avisos chegam neste aparelho.' }];
    else if (p.acao === 'avisar') {
      const l = (Array.isArray(p.avisos) ? p.avisos : []).slice(0, 20).filter((a) => a?.id && TIPOS.includes(a.tipo) && a.titulo).map((a) => ({ id: String(a.id).slice(0, 120), tipo: a.tipo, titulo: String(a.titulo).slice(0, 120), texto: String(a.texto || '').slice(0, 300) }));
      // Depois de cada impressão, confere se algum rolo ficou baixo. Um aviso por compra.
      const [d] = await db('dados?select=doc'), doc = d?.doc;
      if (doc?.filamentos?.length) {
        const vivos = (k) => (doc[k] || []).filter((x) => !x.del), [[m], lista] = await Promise.all([db('impressora?select=estado'), db('impressoes?select=id,situacao,pct,uso,arq&order=inicio.desc&limit=200')]);
        const maq = { vinculos: vivos('vinculos'), encaixes: vivos('encaixes'), lista, estado: m?.estado };
        for (const f of vivos('filamentos')) { const r = resta(f, vivos('pedidos'), maq); if (r < (doc.cfg?.aviso ?? 200)) l.push({ id: `fil-${f.id}-${Math.round(f.g)}`, tipo: 'filamento', titulo: `${f.nome} está acabando`, texto: `Restam cerca de ${N(Math.max(0, r))} g. Hora de comprar.` }); }
      }
      if (l.length) novos = await db('avisos', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: JSON.stringify(l.map((a) => ({ user_id, ...a }))) });
      await db(`avisos?criado=lt.${new Date(Date.now() - 60 * 864e5).toISOString()}`, { method: 'DELETE' });
    } else return dizer({ erro: 'pedido' }, 400);
    let enviados = 0, falhas = 0;
    if (novos.length) {
      const chave = await chaveDoServidor(), ap = (await db('aparelhos?select=endpoint,p256dh,auth,prefs')).filter((a) => p.acao !== 'teste' || a.endpoint === p.endpoint);
      await Promise.all(ap.flatMap((a) => novos.filter((n) => a.prefs?.[n.tipo] !== false).map(async (n) => {
        if (!permitido(a.endpoint)) return;
        try {
          const r = await fetch(a.endpoint, { method: 'POST', headers: { Authorization: await assinar(a.endpoint, chave, SITE), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '14400', Urgency: 'high' }, body: await cifrar(JSON.stringify({ id: n.id, titulo: n.titulo, texto: n.texto }), a.p256dh, a.auth) });
          await r.body?.cancel(); if (r.ok) enviados++; else { falhas++; if (r.status === 404 || r.status === 410) await db(`aparelhos?endpoint=eq.${encodeURIComponent(a.endpoint)}`, { method: 'DELETE' }); }
        } catch { falhas++; }
      })));
    }
    return dizer({ novos: novos.length, enviados, falhas });
  } catch (e) { console.error(e?.message); return dizer({ erro: 'interno' }, 500); }
});
