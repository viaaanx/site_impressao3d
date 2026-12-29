import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url));
// Sem isto combinando, os agentes instalados recusam a atualização.
test('agente publicado combina com o aviso de versão', () => {
  const j = JSON.parse(ler('baixar/agente.json')), v = (f, re) => +String(ler(f)).match(re)[1];
  assert.equal(createHash('sha256').update(ler('baixar/AgenteImpressora.exe')).digest('hex'), j.sha256);
  assert.equal(j.versao, v('agente/main.go', /^var versao = (\d+)/m)); assert.equal(j.versao, v('agente.js', /VERSAO = (\d+)/));
});
test('a função de avisos usa a mesma conta de estoque', () => assert.equal(String(ler('supabase/functions/avisos/calc.js')), String(ler('calc.js'))));
