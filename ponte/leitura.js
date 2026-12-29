// Transforma as mensagens da impressora no que o site mostra. Sem rede, dá para testar.
export function juntar(a, b) { // a A1 manda só o que mudou
  for (const [k, v] of Object.entries(b)) {
    if (k === 'tray' || (k === 'ams' && Array.isArray(v))) { a[k] ||= []; for (const x of v) { const i = a[k].findIndex((y) => y.id === x.id); i < 0 ? a[k].push(structuredClone(x)) : juntar(a[k][i], x); } }
    else if (v && typeof v === 'object' && !Array.isArray(v)) juntar((a[k] = a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? a[k] : {}), v);
    else a[k] = v;
  }
  return a;
}
const SIT = { RUNNING: 'imprimindo', PAUSE: 'pausada', PREPARE: 'preparando', SLICING: 'preparando', FINISH: 'terminou', FAILED: 'parou', IDLE: 'livre' };
const cor = (c) => (/^[0-9a-f]{8}$/i.test(c || '') && !/00$/.test(c) ? `#${c.slice(0, 6)}` : '');
export function resumir(p) {
  const ams = (p.ams?.ams?.[0]?.tray || []).map((t) => ({ vaga: +t.id + 1, tipo: t.tray_type || '', cor: cor(t.tray_color), resta: t.tray_type && Number.isFinite(+t.remain) ? +t.remain : -1, usando: String(p.ams.tray_now) === String(t.id) }));
  const ativa = ams.find((t) => t.usando);
  return { situacao: SIT[p.gcode_state] || 'livre', nome: p.subtask_name || String(p.gcode_file || '').split('/').pop(), pct: +p.mc_percent || 0, minutos: +p.mc_remaining_time || 0, camada: +p.layer_num || 0, camadas: +p.total_layer_num || 0, erro: +p.print_error || 0, cor: ativa?.cor || '', ams };
}
const RODANDO = ['imprimindo', 'pausada', 'preparando'];
// atual = impressão em andamento guardada em disco. Devolve { atual, encerrada }.
export function acompanhar(atual, r, tarefa, agora = new Date()) {
  const t = tarefa && tarefa !== '0' ? String(tarefa) : null, fechar = (sit) => ({ ...atual, fim: agora.toISOString(), situacao: sit, pct: sit === 'terminou' ? 100 : atual.pct });
  if (RODANDO.includes(r.situacao)) {
    const mesma = atual && atual.nome === r.nome && (!t || !atual.tarefa || atual.tarefa === t);
    if (mesma) return { atual: { ...atual, tarefa: atual.tarefa || t, pct: Math.max(atual.pct, r.situacao === 'preparando' ? 0 : r.pct) }, encerrada: null };
    return { atual: { id: `${agora.getTime()}-${t || 'local'}`, tarefa: t, nome: r.nome, inicio: agora.toISOString(), pct: r.situacao === 'preparando' ? 0 : r.pct }, encerrada: atual ? fechar(atual.pct >= 99 ? 'terminou' : 'parou') : null };
  }
  if (!atual) return { atual: null, encerrada: null };
  return { atual: null, encerrada: fechar(r.situacao === 'terminou' || (r.situacao === 'livre' && atual.pct >= 99) ? 'terminou' : 'parou') };
}
