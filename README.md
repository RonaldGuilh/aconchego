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
./supabase/run-tests.sh      # banco: 108 verificações de isolamento e permissões (precisa de PostgreSQL)
cd worker && npm test        # servidor das fotos e das notificações: 25 testes
cd app && npm test           # app: idade, EXIF, datas, fila de envio, avisos, convites (47 testes)
```

## Fase 2 (esta entrega)

- **Convites por link** (Família › Convidar pessoas): vale 7 dias e até 10 pessoas, pode ser cancelado.
  O banco guarda só o hash do link. Quem abre vê só o nome da família e de quem convidou.
- **Aprovação**: quem usa o link fica "aguardando". Administradores recebem aviso e aprovam ou recusam.
- **Permissões por pessoa**, com perfis prontos ("Só ver e comentar", "Ver e enviar fotos", "Família próxima")
  ou uma a uma: comentar, enviar fotos, envio com aprovação, salvar no aparelho, enviar para fora, print/web.
  Papéis: administrador, coadministrador (aprova e muda familiares) e familiar. Tirar alguém corta o acesso na hora.
- **Aprovação de fotos** enviadas por familiares (uma a uma ou todas de uma vez).
- **Curtidas e comentários** em cada foto, com contadores na grade.
- **Avisos** no app (sino no Início) e **notificações no celular** (Expo Push, enviadas pelo Worker a cada
  minuto). 12 fotos seguidas viram um aviso só. Cada pessoa escolhe o que quer receber.
- **Salvar no aparelho** e **enviar para alguém**, só para quem tem a permissão.

## Fase 1

Login por código no e-mail, consentimento LGPD, criar família, filhos (inclusive gestação),
conexão com o Google Drive, envio de fotos em lote (segundo plano, progresso, retomada, aviso de
duplicados), organização pela data original (EXIF) com correção manual, idade em cada foto,
Início por dia e Linha do tempo por mês, foto em tela cheia, layout de iPad/web com abas na lateral.

Modo demonstração: sem `EXPO_PUBLIC_SUPABASE_URL` o app roda sem servidor, com dados só no aparelho
(código de entrada `123456`). É o que está na prévia web.

Prévia publicada (modo demonstração): https://ronaldguilh.github.io/aconchego/ — publicada pelo GitHub Actions a cada push na `main` (veja `.github/workflows/pages.yml`).

Veja `docs/CONFIGURAR.md` para criar as contas e `docs/TESTAR-NO-CELULAR.md` para instalar no celular.
