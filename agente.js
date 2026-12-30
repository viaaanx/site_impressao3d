// Conversa com o agente da impressora, um programa que roda no PC de casa e só atende neste mesmo computador.
const URL_AGENTE = window.AGENTE || 'http://127.0.0.1:47615';
export const VERSAO = 7;
export const noPC = () => /Windows/.test(navigator.userAgent) || !!window.AGENTE;
// 'granted', 'prompt' ou 'denied'. Navegadores sem essa permissão devolvem 'granted'.
export async function permissao() {
  for (const name of ['loopback-network', 'local-network-access']) try { return (await navigator.permissions.query({ name })).state; } catch {}
  return 'granted';
}
async function falar(caminho, corpo, espera) {
  const op = { cache: 'no-store', signal: AbortSignal.timeout(espera), targetAddressSpace: 'loopback', ...(corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : {}) };
  const r = await fetch(URL_AGENTE + caminho, op); if (!r.ok) throw new Error('agente'); return r.json();
}
export const lerAgente = (espera = 2500) => falar('/estado', null, espera).catch(() => null);
export const configurar = (d) => falar('/configurar', d, 45000);
export const atualizar = () => falar('/atualizar', {}, 45000);
export const remover = () => falar('/remover', {}, 5000);
