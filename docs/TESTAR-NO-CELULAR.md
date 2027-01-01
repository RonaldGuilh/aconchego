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

## Roteiro de teste (10 minutos)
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
