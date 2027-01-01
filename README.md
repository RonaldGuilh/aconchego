# Aconchego

Álbum de família privado para fotos e vídeos de bebês. iPhone, iPad, Android e web, em português.
Uso pessoal, sem planos pagos. Fotos ficam numa pasta do Google Drive do administrador.

## Estrutura

| Pasta | O que é |
|---|---|
| `app/` | App Expo + TypeScript (Expo Router). Mesmo código para iOS, Android e web. |
| `supabase/` | Banco: migração com Row Level Security e testes de isolamento entre famílias. |
| `worker/` | Cloudflare Worker: "porteiro" que confere permissão e lê/grava no Google Drive. |

## Rodar os testes

```bash
./supabase/run-tests.sh      # banco: 40 verificações de isolamento e permissões (precisa de PostgreSQL)
cd worker && npm test        # servidor das fotos: 19 testes
cd app && npm test           # app: idade, EXIF, organização por data, fila de envio (39 testes)
```

## Fase 1 (esta entrega)

Login por código no e-mail, consentimento LGPD, criar família, filhos (inclusive gestação),
conexão com o Google Drive, envio de fotos em lote (segundo plano, progresso, retomada, aviso de
duplicados), organização pela data original (EXIF) com correção manual, idade em cada foto,
Início por dia e Linha do tempo por mês, foto em tela cheia, layout de iPad/web com abas na lateral.

Modo demonstração: sem `EXPO_PUBLIC_SUPABASE_URL` o app roda sem servidor, com dados só no aparelho
(código de entrada `123456`). É o que está na prévia web.

Prévia publicada (modo demonstração): https://ronaldguilh.github.io/aconchego/ — publicada pelo GitHub Actions a cada push na `main` (veja `.github/workflows/pages.yml`).

Veja `docs/CONFIGURAR.md` para criar as contas e `docs/TESTAR-NO-CELULAR.md` para instalar no celular.
