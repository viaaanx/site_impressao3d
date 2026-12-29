// Apresentação do painel: aparece uma vez em cada aparelho e pode ser revista em Ajustes, Conta.
import { objeto, carretel, marca } from './art.js';
const VISTO = 'camada:tour', AZUL = '#2F6FDE', VERDE = '#17A268', AMARELO = '#F5B81C', QUENTE = '#F2541B';
const custos = [['Filamento', AZUL, 9], ['Energia e desgaste', AMARELO, 5], ['Seu tempo', VERDE, 5], ['Seu lucro', QUENTE, 9]];
const etapa = (n, sub, k, cor) => `<li><svg viewBox="0 0 40 34" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<rect x="${[2, 5, 3, 7][i]}" y="${26 - i * 8}" width="${[36, 30, 34, 26][i]}" height="6.4" rx="3.2" fill="${i < k ? cor : '#C3D1CC'}"/>`).join('')}</svg><span><b>${n}</b>${sub}</span></li>`;
const passos = (feito) => [
  { t: 'Boas-vindas à Willab Print', p: 'Este painel calcula o preço das peças, organiza os pedidos e mostra quanto sobrou para você. Em um minuto você conhece tudo.', a: `<div class="t-marca">${marca()}</div>` },
  { t: 'Descubra quanto cobrar', p: 'Em Preço, abra o arquivo fatiado do Bambu Studio ou digite o peso e o tempo da impressão. O painel soma os custos e sugere o preço para cada lugar de venda.', a: `<div class="t-preco">${objeto('vaso', custos.flatMap(([, c, n]) => Array(n).fill(c)), 28, { bico: false, rotulo: 'Peça dividida em camadas, uma cor para cada custo' })}<ul>${[...custos].reverse().map(([n, c]) => `<li><i style="background:${c}"></i>${n}</li>`).join('')}</ul></div>` },
  { t: 'Acompanhe cada pedido', p: 'O pedido entra na fila, vai para a impressão e fica pronto. Um toque passa para a próxima etapa. Na venda direta, anote o sinal e o painel lembra quanto falta receber.', a: `<ul class="t-etapas">${etapa('Na fila', 'Esperando a vez', 1, AZUL)}${etapa('Imprimindo', 'Já descontou o filamento', 3, AZUL)}${etapa('Pronto', 'Falta entregar e receber', 4, VERDE)}</ul>` },
  { t: 'Saiba a hora de comprar', p: 'Cadastre seus rolos em Filamentos. Quando um pedido começa a imprimir, o gasto sai do rolo sozinho, e o Início avisa quando estiver acabando.', a: `<ul class="t-rolos"><li>${carretel(QUENTE, .9)}Cheio</li><li>${carretel(AZUL, .5)}Na metade</li><li>${carretel(AMARELO, .08)}<b>Comprar</b></li></ul>` },
  { t: feito ? 'Tudo pronto' : 'Comece pelos custos', p: feito ? 'O Início mostra quanto você vendeu, quanto sobrou e quanto falta para a meta do mês: o capacete vai sendo impresso junto.' : 'Informe quanto custou a impressora, o filamento e a energia. Com isso o preço sai certo, e o capacete do Início vai sendo impresso conforme você chega na meta do mês.', a: objeto('capacete', Array(19).fill(QUENTE), 28, { rotulo: 'Capacete sendo impresso conforme a meta do mês' }) },
];
const marcar = () => { try { localStorage.setItem(VISTO, '1'); } catch {} };
export const jaViu = () => { try { return !!localStorage.getItem(VISTO); } catch { return true; } };
export function apresentar({ feito, custosJa }) {
  const d = document.querySelector('#tour'), l = passos(feito); let i = 0;
  const pintar = (dir = 1) => {
    const x = l[i], fim = i === l.length - 1;
    d.innerHTML = `<div class="t-arte" style="--dir:${dir}">${x.a}</div><div class="t-texto"><div class="topo"><div class="t-camadas" role="img" aria-label="Passo ${i + 1} de ${l.length}">${l.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div>${fim ? '' : '<button type="button" class="link" data-t="sair">Pular</button>'}</div>
      <h2 id="t-titulo" tabindex="-1">${x.t}</h2><p>${x.p}</p><div class="acoes">${fim && !feito ? '<button type="button" class="b" data-t="custos">Informar os custos</button><button type="button" class="b vazado" data-t="sair">Ver o painel</button>' : `<button type="button" class="b" data-t="${fim ? 'sair' : 'ir'}">${fim ? 'Ver o painel' : i ? 'Próximo' : 'Conhecer o painel'}</button>${i ? '<button type="button" class="b vazado" data-t="voltar">Voltar</button>' : ''}`}</div></div>`;
    d.querySelector('#t-titulo').focus({ preventScroll: true });
  };
  const andar = (n) => { const k = Math.max(0, Math.min(l.length - 1, i + n)); if (k !== i) { i = k; pintar(n); } };
  d.onclick = (e) => { const a = e.target.closest('[data-t]')?.dataset.t; if (a === 'ir') andar(1); if (a === 'voltar') andar(-1); if (a === 'sair' || a === 'custos') d.close(); if (a === 'custos') custosJa(); };
  d.onkeydown = (e) => { if (e.key === 'ArrowRight') andar(1); if (e.key === 'ArrowLeft') andar(-1); };
  let x0 = null; d.ontouchstart = (e) => { x0 = e.touches[0].clientX; }; d.ontouchend = (e) => { const v = e.changedTouches[0].clientX - x0; if (x0 != null && Math.abs(v) > 60) andar(v < 0 ? 1 : -1); x0 = null; };
  d.onclose = marcar; pintar(); d.showModal(); d.querySelector('#t-titulo').focus({ preventScroll: true });
}
