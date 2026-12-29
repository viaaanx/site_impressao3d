import test from 'node:test'; import assert from 'node:assert/strict';
import { CFG_PADRAO as c, custo, preco, taxa, lerNumero, camadas, juntar, resta, feitas, pedidoDaImpressao, aReceber } from '../calc.js';
const p = { g: 80, h: 4, m: 0, qtd: 1, manual: 10, extras: 0 };
test('custo e preços iguais aos da planilha', () => { const t = custo(p, c).total; assert.ok(Math.abs(t - 18.2016) < 1e-9); assert.deepEqual(c.canais.map((k) => preco(t, k, 20)), [22.9, 37.9, 37.9]); assert.deepEqual(c.canais.map((k) => preco(t, k, 0, false)), [18.21, 28.38, 29.02]); });
test('taxa muda na faixa certa', () => { assert.equal(taxa(79.99, c.canais[1]), 20.5); assert.equal(taxa(80, c.canais[1]), 27.2); });
test('preço sugerido sempre cobre a margem', () => { for (const k of c.canais) for (let t = 1; t < 400; t += .37) { const v = preco(t, k, 20); assert.ok(v - taxa(v, k) - t >= v * .2 - .011, `${k.nome} ${t} ${v}`); } });
test('lê número brasileiro', () => assert.deepEqual(['1.234,50', '40,5', '40.5', '1.500', ''].map(lerNumero), [1234.5, 40.5, 40.5, 1500, 0]));
test('camadas somam o total', () => assert.equal(camadas([{ valor: 100, cor: 'a' }, { valor: .1, cor: 'b' }, { valor: 3, cor: 'c' }], 28).length, 28));
test('junta aparelhos pela edição mais recente', () => { const r = juntar({ cfg: { u: 1 }, pecas: [{ id: 1, u: 5, del: true }], filamentos: [], pedidos: [] }, { cfg: { u: 2 }, pecas: [{ id: 1, u: 3 }, { id: 2, u: 1 }], filamentos: [], pedidos: [] }); assert.equal(r.cfg.u, 2); assert.ok(r.pecas[0].del); assert.equal(r.pecas.length, 2); });
test('estoque só desconta o que foi impresso', () => assert.equal(resta({ id: 'f', g: 1000, testes: 50 }, [{ filId: 'f', status: 'Pronto', gramas: 88, qtd: 2 }, { filId: 'f', status: 'Na fila', gramas: 88, qtd: 1 }]), 774));
test('lote divide a embalagem quando vai tudo junto', () => { const q = { g: 60, h: 3, m: 0, qtd: 6, manual: 5, extras: .5 }; const um = custo(q, c).total; assert.ok(Math.abs(um - custo(q, c, 50).total - 2 * 49 / 50) < 1e-9); assert.equal(custo(q, c, 50, false).total, um); });
test('impressões ligadas contam peças e só o filamento usado', () => {
  const o = { id: 'o', filId: 'f', status: 'Imprimindo', qtd: 50, gramas: 11, gPeca: 10 };
  const m = { vinculos: [{ id: '1', pedidoId: 'o', pecas: 6 }, { id: '2', pedidoId: 'o', pecas: 6 }, { id: '3', pedidoId: 'o', pecas: 6 }], lista: [{ id: '1', situacao: 'terminou', pct: 100 }, { id: '2', situacao: 'parou', pct: 50 }], estado: { id: '3', pct: 10 } };
  assert.equal(feitas(o, m), 6); assert.equal(resta({ id: 'f', g: 1000 }, [o], m), 904); assert.equal(resta({ id: 'f', g: 1000 }, [{ ...o, status: 'Entregue' }], m), 500);
});
test('liga a impressão só quando não há dúvida', () => { const a = { id: 1, nome: 'Chaveiro João', pecaId: 'p' }; assert.equal(pedidoDaImpressao('chaveiro_joao.gcode.3mf', [a], []), a); assert.equal(pedidoDaImpressao('chaveiro joao', [a, { ...a, id: 2 }], []), null); assert.equal(pedidoDaImpressao('v3 final', [a], [{ id: 'p', arq: { nome: 'V3-final.3mf' } }]), a); });
test('a receber conta só venda direta em aberto', () => { const o = { preco: 45, qtd: 2, canal: 'Direto', status: 'Pronto' }; assert.equal(aReceber(o, c), 90); assert.equal(aReceber({ ...o, pago: 40.1 }, c), 49.9); assert.equal(aReceber({ ...o, pago: 200 }, c), 0); assert.equal(aReceber({ ...o, canal: 'Shopee' }, c), 0); assert.equal(aReceber({ ...o, status: 'Entregue' }, c), 0); assert.equal(aReceber({ ...o, status: 'Entregue', pago: 0 }, c), 90); assert.equal(aReceber({ ...o, status: 'Cancelado' }, c), 0); });
