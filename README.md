# Willab Print

Preço, pedidos e filamento do negócio de impressão 3D. HTML, CSS e JavaScript puros, sem build.

## Publicar

A Vercel publica sozinha cada mudança enviada para a branch `main`. Framework Preset: Other, sem comando de build.

No celular, abra o endereço e use "Adicionar à Tela de Início". Ele abre como aplicativo e funciona sem internet.

## Sincronizar entre aparelhos

Sem isso, os dados ficam só no navegador de cada aparelho.

1. Crie um projeto no Supabase.
2. Rode `supabase.sql` no SQL Editor.
3. Em Authentication, crie o usuário (e-mail e senha) e desative novos cadastros.
4. Copie a URL do projeto e a chave publishable (ou anon) para `config.js` e publique de novo.

O site passa a pedir login. Use a mesma conta em todos os aparelhos. Se dois editarem o mesmo registro, vale a edição mais recente.

## Ligar a impressora (Bambu Lab A1)

No painel, em Ajustes, Impressora, baixe o agente no computador com Windows que fica em casa e siga os passos. Ele só lê: não inicia nem cancela impressões, e a A1 continua com a nuvem e o Bambu Handy.

- Lê no cartão da impressora o peso e o tempo de cada mesa (FTPS, porta 990, só lista e baixa). Se não achar o arquivo, vale o peso informado no painel.
- Acha a impressora sozinho na rede e acompanha se o roteador trocar o IP.
- Abre junto com o Windows e evita que o PC suspenda durante a impressão.
- O código de acesso e a sessão ficam só em `%LOCALAPPDATA%\AgenteImpressora`. O painel fala com ele por `127.0.0.1`.
- Só aceita pedidos do endereço em `painel`, no `agente/main.go`. Se o endereço do site mudar, atualize e gere de novo.

Para lançar uma versão nova: aumente `versao` no `agente/main.go` e `VERSAO` no `agente.js`, rode `agente/gerar.sh` (precisa do Go) e publique. Os agentes instalados conferem `baixar/agente.json` um minuto depois de abrir e a cada 6 horas, validam o arquivo pelo SHA-256 e se trocam quando a impressora está livre. Se a versão nova não abrir, a anterior volta.

Se você já tinha rodado `supabase.sql`, rode de novo: ele cria as tabelas da impressora e o espaço dos arquivos.

## Catálogo público

`/catalogo` é a página do link da bio. Ela lê sem login só as peças marcadas como "Mostrar no catálogo". O cadastro fica no painel, em Catálogo, e as fotos vão para o espaço `vitrine` do Supabase, já reduzidas e sem os dados de localização do celular. O endereço da loja (`willabprint`) está em `catalogo.js` e na tabela `loja`.

## Arquivos

- `catalogo.html`, `catalogo.css`, `catalogo.js`: página pública
- `vitrine.js`: cadastro do catálogo na nuvem

- `ler3mf.js`: lê peso, tempo e foto do arquivo fatiado
- `arquivos.js`: guarda os `.3mf`
- `tour.js`: apresentação do primeiro acesso
- `agente.js`: conversa com o agente da impressora
- `agente/`: código do agente, em Go

- `calc.js`: contas de custo, preço, taxas e estoque
- `store.js`: dados locais e sincronização
- `art.js`: desenhos em camadas
- `app.js`: telas

`npm run dev` abre localmente e `npm test` confere as contas.

## Esqueci a senha

Está pronto, mas escondido. Para ligar: configure o SMTP e o URL Configuration em Authentication, no Supabase, e acrescente `recuperar: true` em `config.js`.

## Notificações

O agente percebe o evento e chama a função `supabase/functions/avisos`, que guarda o aviso e envia para os aparelhos ligados. A chave que assina os envios é criada pela própria função e fica em `avisos_chave`, sem acesso de fora.

- Ao mudar `calc.js`, copie para `supabase/functions/avisos/calc.js` e publique a função de novo: ela usa a mesma conta de estoque.
- Para avisar uma novidade do painel, troque o `id`, o `titulo` e o `texto` em `novidades.json`. Os agentes conferem de hora em hora.
