# Configurar os serviços (uma vez)

Tudo nos planos gratuitos. Leva cerca de 30 minutos.

## 1. Supabase (login e banco)
1. Crie um projeto em supabase.com (região São Paulo).
2. Em SQL Editor, rode os arquivos de `supabase/migrations/` em ordem
   (`20270101000000_fase1.sql`, depois `20270102000000_fase2.sql`).
3. Em Authentication › Providers, deixe E-mail ligado com "Email OTP" (código de 6 dígitos).
   Em Authentication › Email Templates › Magic Link, use `{{ .Token }}` no texto para enviar o código.
4. Anote: Project URL, anon key e service_role key (Settings › API). A service_role só vai no Worker.
5. Plano grátis pausa após 7 dias sem uso: crie uma tarefa agendada que chame `/health` do Worker
   e faça uma consulta simples, ou use o plano Pro.

## 2. Google Cloud (acesso ao Drive)
1. Crie um projeto em console.cloud.google.com e ative a "Google Drive API".
2. Tela de consentimento OAuth: tipo Externo, escopo `.../auth/drive.file` apenas.
   Publique o app ("Em produção"): em modo de teste o acesso vence a cada 7 dias.
3. Credenciais › ID do cliente OAuth › Aplicativo da Web. URI de redirecionamento:
   `https://aconchego-fotos.SEU-USUARIO.workers.dev/drive/callback`.
4. Anote Client ID e Client secret.

## 3. Cloudflare Worker (porteiro das fotos)
```bash
cd worker
npx wrangler login
# edite wrangler.toml (SUPABASE_URL, PUBLIC_URL, APP_RETURN_PREFIXES)
npx wrangler secret put SUPABASE_ANON_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"   # use em TOKEN_ENC_KEY
npx wrangler secret put TOKEN_ENC_KEY
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"   # use em SIGNING_SECRET
npx wrangler secret put SIGNING_SECRET
npx wrangler deploy
```

## 4. Notificações no celular (Fase 2)
1. `cd app && npx eas-cli@latest init` cria o projeto no Expo e grava o `projectId` no app.
   Sem isso, o celular não recebe notificações (os avisos continuam aparecendo dentro do app).
2. iPhone: na primeira build, o EAS pergunta se pode criar a chave de notificações da Apple. Responda sim.
3. Android: crie um projeto no Firebase, baixe o `google-services.json` e siga
   https://docs.expo.dev/push-notifications/fcm-credentials/ (é grátis).
4. O Worker já manda as notificações a cada minuto (veja `[triggers]` em `worker/wrangler.toml`).
   Se ligar "Enhanced security for push" na conta Expo, grave o token com
   `npx wrangler secret put EXPO_ACCESS_TOKEN`.

## 5. App
```bash
cd app
cp .env.example .env     # preencha URL e anon key do Supabase, o endereço do Worker e o do site
                         # (EXPO_PUBLIC_WEB_URL: é o endereço que vai nos links de convite)
npm install
```

## Limites conhecidos
- "Enviar para fora do app" e "Salvar no aparelho" são escondidos de quem não tem a permissão, e salvar a
  original é barrado no servidor. Mas quem vê uma foto sempre pode fotografar a tela com outro aparelho:
  nenhuma permissão impede isso.
- Links de convite abrem a versão web. Quem tem o app instalado também pode colar o link na tela
  "Criar a família" › "Recebeu um convite?". Abrir direto no app (Universal Links) fica para a Fase 5.
- Na web, o navegador não deixa detectar print. Por isso só quem tem a permissão "tirar print"
  vê fotos pela web. O app avisa o servidor se está na web; um aparelho adulterado poderia mentir,
  e essa limitação é inevitável.
- Retomada de envio: cada foto é enviada em 3 arquivos (original, exibição, miniatura). Se a
  conexão cair, o app pergunta ao Drive o que chegou e só reenvia o arquivo que faltou.
  Envio em pedaços para vídeos longos entra na Fase 3.
- Se o app for fechado à força no iPhone durante o envio, a fila recomeça do arquivo em andamento
  quando ele for aberto de novo.
