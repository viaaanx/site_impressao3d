// Notificações: liga e desliga neste aparelho, e busca o histórico.
import { chamar } from './store.js';
export const PREFS = { inicio: 'Impressão começou', impressao: 'Impressão terminou, parou ou pausou', filamento: 'Filamento acabando', sistema: 'Novidades do painel' };
const iphone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const temPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const registro = async () => { const r = await Promise.race([navigator.serviceWorker.ready, new Promise((ok) => setTimeout(ok, 6000))]); if (!r) throw new Error('sw'); return r; };
const funcao = (corpo) => chamar('/functions/v1/avisos', { method: 'POST', body: JSON.stringify(corpo) });
// 'instalar' (iPhone fora da tela de início), 'sem', 'bloqueado', 'ligado' ou 'desligado'
export async function situacao() {
  if (!temPush) return { modo: iphone && !instalado ? 'instalar' : 'sem' };
  if (Notification.permission === 'denied') return { modo: 'bloqueado' };
  try { const s = await (await registro()).pushManager.getSubscription(); if (!s) return { modo: 'desligado' }; const [a] = await chamar(`/rest/v1/aparelhos?select=prefs&endpoint=eq.${encodeURIComponent(s.endpoint)}`); return a ? { modo: 'ligado', prefs: a.prefs } : { modo: 'desligado' }; } catch { return { modo: 'sem' }; }
}
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function ligar(uid) {
  if (await Notification.requestPermission() !== 'granted') return false; // precisa vir direto do toque
  const { publica } = await funcao({ acao: 'chave' }), r = await registro(), k = Uint8Array.from(atob(publica.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let s = await r.pushManager.getSubscription(); if (s && b64(s.options.applicationServerKey || []) !== publica) { await s.unsubscribe(); s = null; }
  s ||= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k });
  await chamar('/rest/v1/aparelhos', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ user_id: uid, endpoint: s.endpoint, p256dh: b64(s.getKey('p256dh')), auth: b64(s.getKey('auth')) }) });
  await funcao({ acao: 'teste', endpoint: s.endpoint }).catch(() => {}); return true;
}
const este = async () => temPush && (await (await registro()).pushManager.getSubscription());
export async function desligar() { const s = await este(); if (!s) return; await chamar(`/rest/v1/aparelhos?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE' }); await s.unsubscribe(); }
export async function preferir(prefs) { const s = await este(); if (s) await chamar(`/rest/v1/aparelhos?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ prefs }) }); }
export const conferirRolos = () => funcao({ acao: 'avisar', avisos: [] });
export const lerAvisos = () => chamar('/rest/v1/avisos?select=id,tipo,titulo,texto,criado&order=criado.desc&limit=30');
export const lerNovidade = () => fetch('/novidades.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
