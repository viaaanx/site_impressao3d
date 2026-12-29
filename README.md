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

A pasta `ponte` roda em um computador na mesma rede da impressora. Ela só lê: não inicia nem cancela impressões, e a A1 continua com a nuvem e o Bambu Handy.

1. Instale o Node.js LTS nesse computador e copie a pasta do projeto para ele.
2. Pegue na tela da impressora o IP, o número de série e o código de acesso.
3. Rode `1-configurar.bat`. Dá para pular a parte do Supabase e fazer depois.
4. Rode `2-testar.bat`. Se aparecer "FUNCIONOU", a leitura está liberada.
5. Com o Supabase conectado, rode `4-iniciar-com-windows.bat`.

No Linux ou Raspberry Pi: `npm install`, `node ponte.js configurar`, `node ponte.js testar` e `node ponte.js`.

O código de acesso e a chave de sessão ficam só em `ponte/config.local.json`. Não envie esse arquivo para o GitHub. Reserve um IP fixo para a impressora no roteador, para a ponte não perder o endereço.

O computador não pode entrar em suspensão durante a impressão. O que aconteceu com a ponte desligada só aparece se a impressão ainda estiver em andamento, ou recém-terminada, quando ela voltar.

Se você já tinha rodado `supabase.sql`, rode de novo: ele cria as tabelas da impressora e o espaço dos arquivos.

## Arquivos

- `ler3mf.js`: lê peso, tempo e foto do arquivo fatiado
- `arquivos.js`: guarda os modelos e as fotos
- `estudio.js`: telas Modelos e Posts
- `malha.js` e `visor.js`: leitura e visualização 3D de `.3mf` e `.stl`
- `posts.js`: arte e legenda do Instagram
- `reel.js`: transforma o timelapse da impressora em Reel (usa `mp4.js`, a biblioteca mp4-muxer)

- `calc.js`: contas de custo, preço, taxas e estoque
- `store.js`: dados locais e sincronização
- `art.js`: desenhos em camadas
- `app.js`: telas

`npm run dev` abre localmente e `npm test` confere as contas.
