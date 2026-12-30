import test from 'node:test'; import assert from 'node:assert/strict';
import { CFG_PADRAO as c, custo, preco, taxa, lerNumero, camadas, juntar, resta, feitas, pedidoDaImpressao, aReceber, consumo, rateio, roloPelaCor, mesasFeitas, kitDaImpressao, destinoDe, impressas, corrigir, pesoEstranho } from '../calc.js';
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
test('desconta do rolo que a impressora usou, não do que está no pedido', () => {
  const o = { id: 'o', status: 'Imprimindo', filId: 'azul', gramas: 11, gPeca: 10, qtd: 4 }, enc = [{ id: 't1', filId: 'laranja' }, { id: 't2', filId: 'branco' }], fil = (id) => ({ id, g: 1000 });
  const m = (uso, pct = 100) => ({ vinculos: [{ id: 'i', pedidoId: 'o', pecas: 4 }], lista: [{ id: 'i', situacao: pct === 100 ? 'terminou' : 'parou', pct, uso }], encaixes: enc });
  assert.deepEqual(consumo(o, m([{ troca: 't1', pct: 100 }])), { laranja: 40 });
  assert.equal(resta(fil('azul'), [o], m([{ troca: 't1', pct: 100 }])), 1000); assert.equal(resta(fil('laranja'), [o], m([{ troca: 't1', pct: 100 }])), 960);
  assert.deepEqual(consumo(o, m([{ troca: 't1', pct: 25 }, { troca: 't2', pct: 75 }])), { laranja: 10, branco: 30 });
  assert.deepEqual(consumo(o, m([{ troca: 'novo', pct: 100 }])), { azul: 40 }); assert.deepEqual(consumo(o, m(null)), { azul: 40 });
  assert.deepEqual(consumo(o, m([{ troca: 't1', pct: 50 }], 50)), { laranja: 20 });
  assert.deepEqual(consumo({ ...o, status: 'Pronto', qtd: 5 }, m([{ troca: 't1', pct: 100 }])), { laranja: 50 });
  const t = { ...m([{ troca: 't1', pct: 100 }]), vinculos: [{ id: 'i', pedidoId: 'teste', g: 23 }] }; assert.equal(resta(fil('laranja'), [], t), 977); assert.equal(resta(fil('azul'), [], t), 1000);
});
test('acha o rolo pela cor só quando não há dúvida', () => { const f = [{ id: 1, cor: '#F2F2EC' }, { id: 2, cor: '#1C1C1C' }, { id: 3, cor: '#F2541B' }]; assert.equal(roloPelaCor('#FFFFFF', f).id, 1); assert.equal(roloPelaCor('#00AE42', f), null); assert.equal(roloPelaCor('#FFFFFF', [...f, { id: 4, cor: '#F0F4F4' }]), null); assert.equal(roloPelaCor('', f), null); });
test('kit em várias mesas conta uma fração por impressão', () => {
  const o = { id: 'o', nome: 'Kit', filId: 'f', status: 'Imprimindo', qtd: 1, gramas: 342.1, gPeca: 311, porMesa: 1, mesas: 6 }, l = (n, x = {}) => Array.from({ length: n }, (_, i) => ({ id: `${i}`, nome: 'Gabarito.3mf', situacao: 'terminou', pct: 100, ...x }));
  const m = (lista, estado, g) => ({ lista, estado, encaixes: [], vinculos: [...lista, ...(estado ? [estado] : [])].map((i) => ({ id: i.id, pedidoId: 'o', pecas: 1, g })) }), f = { id: 'f', g: 1000 };
  assert.ok(Math.abs(resta(f, [o], m([], { id: 'a', pct: 50 })) - (1000 - 311 / 12)) < 1e-9);
  assert.equal(resta(f, [o], m([], { id: 'a', pct: 50 }, 48)), 976);
  assert.deepEqual(mesasFeitas(o, m(l(2))), { prontas: 2, total: 6 }); assert.ok(feitas(o, m(l(5))) < 1); assert.equal(feitas(o, m(l(6))), 1);
  assert.ok(Math.abs(resta(f, [{ ...o, status: 'Pronto' }], m(l(6))) - 689) < 1e-9);
  assert.equal(kitDaImpressao('Gabarito', [o], m(l(1))), o); assert.equal(kitDaImpressao('Outro', [o], m(l(1))), null); assert.equal(kitDaImpressao('Gabarito', [{ ...o, mesas: 1 }], m(l(1))), null);
});
test('peso lido da impressora vale para pedido, teste e impressão sem resposta', () => {
  const f = { id: 'f', g: 1000 }, u = [{ troca: 't', pct: 100 }], enc = [{ id: 't', filId: 'f' }], i = (id, g, x = {}) => ({ id, nome: 'Kit.3mf', situacao: 'terminou', pct: 100, uso: u, arq: { g, h: 1.5, mesa: 1, mesas: 2, gTotal: 100, hTotal: 3 }, ...x });
  const o = { id: 'o', nome: 'K', filId: 'f', status: 'Imprimindo', qtd: 1, gramas: 110, gPeca: 100, horas: 3, porMesa: 1, mesas: 2 }, v = (id, pedidoId, g) => ({ id, pedidoId, pecas: 1, g });
  const m = (lista, vinculos, estado = null) => ({ lista, vinculos, estado, encaixes: enc });
  assert.equal(resta(f, [o], m([i('1', 48)], [v('1', 'o')])), 952); assert.equal(resta(f, [{ ...o, status: 'Pronto' }], m([i('1', 48), i('2', 54)], [v('1', 'o'), v('2', 'o')])), 898);
  assert.equal(resta(f, [], m([i('1', 48)], [])), 952); assert.equal(resta(f, [], m([i('1', 48)], [v('1', 'estoque')])), 952); assert.equal(resta(f, [], m([i('1', 48)], [v('1', 'teste', 30)])), 970);
  assert.equal(resta(f, [o], m([], [], { id: 'x', pct: 10 })), 1000);
  assert.deepEqual(destinoDe('kit', [], [], m([i('1', 48)], [v('1', 'teste', 30)])), { pedidoId: 'teste', g: 30 }); assert.equal(destinoDe('kit', [], [], m([i('1', 48)], [v('1', 'velho')])), null); assert.deepEqual(destinoDe('kit', [o], [], m([i('1', 48)], [v('1', 'o')])), { pedidoId: 'o' });
  assert.deepEqual(impressas(m([i('1', 48)], []), [])[0], { id: 'i:kit', nome: 'Kit', qtd: 1, mesas: 2, g: 100, h: 3, m: 0 }); assert.equal(impressas(m([i('1', 48)], [v('1', 'o')]), [o])[0].g, 100);
});
test('corrigir peso muda só a parte do custo que depende dele', () => {
  const k = { g: 311, h: 9, m: 50, qtd: 1, manual: 10, extras: 3 }, a = custo(k, c), o = { gPeca: 311, gramas: a.gramas, horas: a.horas, custo: a.total }, b = custo({ ...k, g: 100, h: 2, m: 0 }, c);
  assert.equal(corrigir(o, 311, a.horas, c), o); assert.ok(Math.abs(corrigir(o, 100, 2, c).custo - b.total) < 1e-9); assert.equal(pesoEstranho(311, 6), 'kit'); assert.equal(pesoEstranho(48, 6), ''); assert.equal(pesoEstranho(1200, 1), 'peso');
});
