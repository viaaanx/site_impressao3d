// Ponte: lê a impressora na rede de casa e manda o andamento para o Supabase. Só leitura, não controla a impressora.
import mqtt from 'mqtt';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { juntar, resumir, acompanhar } from './leitura.js';
const pasta = process.env.PONTE_DADOS ? new URL(`file://${process.env.PONTE_DADOS}/`) : new URL('./', import.meta.url);
const CFG = new URL('config.local.json', pasta), ATUAL = new URL('atual.local.json', pasta);
const ler = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
const gravar = (f, v) => { const t = new URL(f.href + '.tmp'); writeFileSync(t, JSON.stringify(v, null, 1), { mode: 0o600 }); renameSync(t, f); };
const log = (...a) => console.log(new Date().toLocaleTimeString('pt-BR'), ...a);
const modo = process.argv[2] || 'ligar'; let cfg = ler(CFG);

async function http(caminho, op = {}, token) {
  const r = await fetch(cfg.url + caminho, { signal: AbortSignal.timeout(15000), ...op, headers: { apikey: cfg.chave, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...op.headers } });
  if (!r.ok) throw Object.assign(new Error(`Supabase respondeu ${r.status}`), { status: r.status });
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
let sessao = null;
async function token() {
  if (sessao && Date.now() < sessao.vence) return sessao.token;
  const s = await http('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: cfg.renovacao }) });
  cfg.renovacao = s.refresh_token; cfg.uid = s.user.id; gravar(CFG, cfg);
  sessao = { token: s.access_token, vence: Date.now() + (s.expires_in - 60) * 1000 }; return sessao.token;
}
const subir = async (tabela, linha) => http(`/rest/v1/${tabela}`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(linha) }, await token());

if (modo === 'configurar') {
  const rl = createInterface({ input: process.stdin, output: process.stdout }), q = async (t, d) => (await rl.question(`${t}${d ? ` [${d}]` : ''}: `)).trim() || d || '';
  const site = new URL('../config.js', import.meta.url), js = existsSync(site) ? readFileSync(site, 'utf8') : '';
  const novo = { ...cfg, ip: await q('IP da impressora', cfg?.ip), serie: (await q('Numero de serie', cfg?.serie)).toUpperCase(), codigo: (await q('Codigo de acesso (LAN Access Code)', cfg?.codigo ? 'manter' : '')) };
  if (novo.codigo === 'manter') novo.codigo = cfg.codigo;
  cfg = novo; gravar(CFG, cfg);
  console.log('\nImpressora salva. Agora a conta do site. Se ainda nao criou o Supabase, aperte Enter para pular.');
  cfg.url = (await q('URL do Supabase', cfg.url || js.match(/url:\s*'([^']+)'/)?.[1])).replace(/\/$/, '');
  if (cfg.url) {
    cfg.chave = await q('Chave publishable', cfg.chave || js.match(/key:\s*'([^']+)'/)?.[1]);
    const email = await q('E-mail da conta do site'), password = await q('Senha (nao fica salva, mas aparece enquanto digita)');
    try { const s = await http('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }); cfg.renovacao = s.refresh_token; cfg.uid = s.user.id; console.log('Conta conectada.'); }
    catch (e) { console.log(e.status === 400 ? 'E-mail ou senha nao conferem. Rode de novo.' : `Nao conectou: ${e.message}`); }
  }
  gravar(CFG, cfg); rl.close(); process.exit(0);
}
if (!cfg?.ip || !cfg.serie || !cfg.codigo) { console.log('Rode o configurar primeiro.'); process.exit(1); }
const teste = modo === 'testar';
if (!teste && !cfg.renovacao) { console.log('Falta conectar a conta do site. Rode o configurar.'); process.exit(1); }

// O certificado da impressora e proprio dela, por isso a verificacao fica desligada nesta conexao local.
const c = mqtt.connect(`mqtts://${cfg.ip}:${cfg.porta || 8883}`, { username: 'bblp', password: cfg.codigo, rejectUnauthorized: false, reconnectPeriod: 10000, connectTimeout: 10000 });
const estado = {}; let atual = ler(ATUAL), recebeu = false, ultimoTxt = '', ultimoEnvio = 0, ultimaMsg = 0, ocupado = false, fila = cfg.pendentes || [];
c.on('connect', () => { log('Conectado na impressora.'); c.subscribe(`device/${cfg.serie}/report`, (e) => { if (e) log('A impressora recusou a leitura:', e.message); else c.publish(`device/${cfg.serie}/request`, JSON.stringify({ pushing: { sequence_id: '0', command: 'pushall' } })); }); });
c.on('error', (e) => log(/auth|refused: (Not|Bad)/i.test(e.message) ? 'Codigo de acesso recusado. Confira na tela da impressora.' : `Sem conexao: ${e.message}`));
c.on('message', (_, m) => {
  let d; try { d = JSON.parse(m).print; } catch { return; } if (!d) return;
  ultimaMsg = Date.now(); juntar(estado, d); if (!estado.gcode_state) return;
  const r = resumir(estado);
  if (teste) { if (!recebeu) { recebeu = true; console.log('\nFUNCIONOU. O que a impressora informou:\n', r); } return; }
  const x = acompanhar(atual, r, estado.subtask_id || estado.task_id);
  if (x.encerrada) { fila.push(x.encerrada); cfg.pendentes = fila; gravar(CFG, cfg); log(`${x.encerrada.nome}: ${x.encerrada.situacao} (${x.encerrada.pct}%)`); }
  if (x.atual?.id !== atual?.id && x.atual) log('Comecou:', x.atual.nome);
  if (JSON.stringify(x.atual) !== JSON.stringify(atual)) { atual = x.atual; gravar(ATUAL, atual); }
  recebeu = true;
});
async function enviar() {
  if (ocupado || !recebeu || Date.now() - ultimaMsg > 120000) return; ocupado = true; // sem mensagens novas, o site mostra "sem sinal"
  try {
    while (fila.length) { const { tarefa, ...i } = fila[0]; await subir('impressoes', { user_id: cfg.uid || (await token(), cfg.uid), ...i }); fila.shift(); cfg.pendentes = fila; gravar(CFG, cfg); }
    const r = { ...resumir(estado), id: atual?.id || null }, t = JSON.stringify(r);
    if (t !== ultimoTxt || Date.now() - ultimoEnvio > 45000) { await token(); await subir('impressora', { user_id: cfg.uid, estado: r, visto: new Date().toISOString() }); ultimoTxt = t; ultimoEnvio = Date.now(); }
  } catch (e) { log(e.status === 400 ? 'A conta do site precisa ser conectada de novo. Rode o configurar.' : `Nao enviou agora, tento de novo: ${e.message}`); }
  finally { ocupado = false; }
}
if (teste) setTimeout(() => { if (!recebeu) console.log('\nNao recebi dados em 25 segundos. Confira o IP, o numero de serie, o codigo e se o computador esta na mesma rede.'); c.end(true, () => process.exit(recebeu ? 0 : 1)); }, +process.env.PONTE_TESTE_MS || 25000);
else { setInterval(enviar, +process.env.PONTE_MS || 5000); setInterval(() => c.connected && c.publish(`device/${cfg.serie}/request`, JSON.stringify({ pushing: { sequence_id: '0', command: 'pushall' } })), 6 * 60000); }
