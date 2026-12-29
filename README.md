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

- Acha a impressora sozinho na rede e acompanha se o roteador trocar o IP.
- Abre junto com o Windows e evita que o PC suspenda durante a impressão.
- O código de acesso e a sessão ficam só em `%LOCALAPPDATA%\AgenteImpressora`. O painel fala com ele por `127.0.0.1`.
- Só aceita pedidos do endereço em `painel`, no `agente/main.go`. Se o endereço do site mudar, atualize e gere de novo.

Para gerar o executável: `cd agente && CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H windowsgui" -o ../baixar/AgenteImpressora.exe .`

Ao mudar o agente, aumente `versao` no `main.go` e `VERSAO` no `agente.js`: o painel avisa para baixar de novo.

Se você já tinha rodado `supabase.sql`, rode de novo: ele cria as tabelas da impressora e o espaço dos arquivos.

## Arquivos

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
