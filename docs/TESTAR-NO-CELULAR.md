# Como testar a Fase 1 no celular

## Jeito rápido: prévia no navegador (qualquer celular)
Abra o link da prévia. É o app em modo demonstração: nada sai do aparelho.

## App de verdade no Android
```bash
cd app
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
```
O EAS mostra um link e um QR code. Abra no Android e instale o APK. Depois, no computador:
```bash
npx expo start --dev-client
```
e leia o QR code com o app instalado. Para um APK que roda sozinho, sem computador:
`--profile preview` (com servidor) ou `--profile demo` (demonstração).

## App de verdade no iPhone e iPad
Precisa da conta de desenvolvedor Apple (US$ 99/ano).
```bash
npx eas-cli@latest device:create        # abre um link: faça no iPhone para cadastrá-lo
npx eas-cli@latest build --profile development --platform ios
```
Instale pelo link que o EAS mostrar. (Na Fase 5 passamos para o TestFlight.)

## Roteiro da Fase 2 (15 minutos, com dois celulares)
Celular A = você (administrador). Celular B = outra pessoa, com outro e-mail.
1. A: Família › Convidar pessoas › escreva "Avós" › Criar link › Enviar por WhatsApp (para você mesmo).
2. B: abra o link › Entrar com e-mail › aceite a privacidade › Pedir para entrar. Aparece "Quase lá!".
3. A: chega a notificação "… pediu para entrar". Toque nela: abre a aba Família com o pedido.
   Toque em "Escolher permissões" › "Só ver e comentar" › Aprovar.
4. B: toque em "Ver se já aprovaram" (ou receba a notificação). As fotos aparecem.
   Na aba Adicionar aparece que falta permissão. Numa foto não há "Salvar no aparelho".
5. B: abra uma foto › Curtir › escreva um comentário. A: recebe as duas notificações; no Início a foto
   mostra ♥ 1 e 💬 1.
6. A: Família › pessoa B › ligue "Enviar fotos" (com aprovação). B: envie 3 fotos.
   A: recebe "… enviou 3 fotos que esperam sua aprovação" › Ver e aprovar › Aprovar todas.
7. A: Família › pessoa B › desligue "Comentar". B: a caixa de comentário some.
8. A: Família › pessoa B › Tirar da família. B: ao abrir o app, não vê mais nada.
9. A: Convidar pessoas › Cancelar o link. Abrir o link de novo mostra "Este convite foi cancelado".
10. Avisos (sino no Início) › desligue "Curtidas". Curtidas novas não geram mais notificação.

Na prévia web (modo demonstração) dá para ver quase tudo sem segundo celular: a família de exemplo já
tem um pedido do "Vô Zé", duas fotos da "Vó Lúcia" esperando aprovação, curtidas e comentários. Para ver
como um familiar enxerga o app, entre com outro navegador, cole o link do convite em "Recebeu um convite?",
peça para entrar e toque em "Simular aprovação".

## Roteiro da Fase 1 (10 minutos)
1. Entre com seu e-mail e o código recebido. Aceite a privacidade e dê seu nome.
2. Crie a família e cadastre o bebê com a data de nascimento.
   Confira no Início: "Fulana tem X meses e Y dias".
3. Aba Família › Conectar Google Drive. Entre com a conta Google e autorize.
   Confira no Drive: surgiu a pasta "Aconchego".
4. Aba Adicionar › Escolher fotos. Escolha 10 fotos antigas e 2 repetidas.
   Deve mostrar o progresso e avisar "2 fotos já estavam no álbum".
5. Durante o envio, ligue o modo avião por 20 segundos e desligue. O envio continua sozinho.
6. Feche o app no meio de outro envio e abra de novo: a fila continua.
7. No Início, as fotos aparecem por dia, com a idade de cada dia, na data em que foram TIRADAS
   (não a data do envio). Abra uma foto › Corrigir data › mude o dia. Ela muda de lugar.
8. Cadastre um segundo filho (Família › Adicionar filho). Abra uma foto › Escolher filhos da foto ›
   marque os dois. Ela aparece nos dois álbuns.
9. Gestação: cadastre um filho "Ainda na barriga" com a data prevista e envie uma foto de ultrassom:
   deve aparecer "Gestação · N semanas".
10. Isolamento: num segundo celular, entre com outro e-mail e crie outra família.
    Nenhuma foto da primeira família aparece.
