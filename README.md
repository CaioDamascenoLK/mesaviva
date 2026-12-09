# Mesa Viva

Site de mesa de RPG ao vivo: o mestre abre uma mesa, os jogadores entram pelo celular com um código, e tudo (fichas, vida, sanidade, dados) aparece na hora pra todo mundo. Tem tela de transmissão pro OBS no estilo das campanhas de Ordem Paranormal, e o mestre controla tudo que aparece e toca nela.

Não precisa de conta nem de login.

## Baixar

Na página de [Releases](https://github.com/CaioDamascenoLK/mesaviva/releases/latest):

- **MesaViva-Setup.exe** (Windows): o app do mestre. Instala com um clique, já vem com o servidor dentro e se atualiza sozinho. Na primeira vez o Windows pergunta se a Mesa Viva pode usar a rede: deixe marcado **Redes privadas**, senão os celulares não acham a mesa.
- **MesaViva.apk** (Android): o app dos jogadores. Acha a mesa sozinho no Wi-Fi, abre em tela cheia, deixa a tela acesa e vibra nos sustos. Os jogadores também podem baixar o APK direto do PC do mestre: o QR code da aba **Mesa** leva até ele.
- **iPhone:** pelo Safari mesmo (a Apple não deixa instalar app fora da loja). Aponte a câmera pro QR code e depois use **Compartilhar → Adicionar à Tela de Início**.

## Trilha viva (música procedural)

Na aba **Palco**, o mestre escolhe um clima (Exploração, Mistério, Tensão, Combate, Horror, Taverna, Épico nórdico, Descanso) e mexe no slider de **tensão**. A música é gerada na hora com **instrumentos gravados de verdade** (violoncelo, contrabaixo, violinos, coral, tímpanos, tambores de guerra, harpa, trompa, flauta…) e os instrumentos entram e saem conforme a tensão sobe.

Ela toca igual e no mesmo compasso em todos os celulares e na transmissão. Nenhum áudio passa pela rede: o servidor só manda o clima, a tensão e uma "semente", e cada aparelho gera as mesmas notas.

Trocar de clima faz a passagem sozinha. Os **Momentos** guardam o clima e a tensão junto com o resto.

## Arquivos MIDI na trilha

Na **Trilha sonora** do Palco, dá pra enviar arquivos **.mid** junto com as músicas. Eles tocam com os mesmos instrumentos gravados da trilha viva, sincronizados em todos os celulares e na transmissão, e podem repetir. Cada instrumento do arquivo vira o mais parecido que a Mesa Viva tem, e a bateria vira percussão.

## Tocar ao vivo (teclado MIDI ou do PC)

Também no **Palco**, o mestre pode tocar por cima da trilha com qualquer instrumento:

- **Teclado MIDI:** é só plugar no PC (funciona no app do PC, no Chrome e no Edge). Pedal de sustain funciona.
- **Teclado do PC:** ligue "Tocar com o teclado do PC". **A S D F G H J K** são as notas brancas, **W E T Y U** as pretas, **Z/X** trocam a oitava, **C/V** a força e **espaço** segura as notas. Os números continuam disparando os efeitos.
- **Na tela:** dá pra tocar no tecladinho com o mouse ou o dedo.

Com "Corrigir as notas pra escala", qualquer nota cai na escala do clima que está tocando. O que o mestre toca sai em todos os aparelhos e na transmissão.

## Rodar sem instalar (Node.js)

1. Instale o **Node.js 18 ou mais novo**: https://nodejs.org (no Raspberry: `sudo apt install nodejs`).
2. Abra um terminal dentro desta pasta e rode:

   ```
   node server.js
   ```

3. Vai aparecer algo assim:

   ```
   Neste computador:  http://localhost:3000
   Na mesma rede:     http://192.168.0.15:3000
   ```

   - Você abre o primeiro endereço.
   - Quem está no **mesmo Wi-Fi** abre o segundo no celular.

Pra trocar a porta: `PORT=8080 node server.js` (no Windows PowerShell: `$env:PORT=8080; node server.js`).

**Atualizando de uma versão antiga:** substitua os arquivos, mas mantenha a pasta `dados`. É lá que ficam as mesas, as imagens e as músicas.

## Jogar com gente de fora da sua casa

O jeito mais fácil e grátis é o túnel da Cloudflare, sem criar conta:

1. Baixe o `cloudflared`: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/
2. Com o servidor rodando, em outro terminal:

   ```
   cloudflared tunnel --url http://localhost:3000
   ```

3. Ele mostra um link `https://alguma-coisa.trycloudflare.com`. Manda esse link pros jogadores.

O link muda toda vez que você roda o túnel. Se quiser um endereço fixo, dá pra hospedar num servidor (VPS, Raspberry com domínio, Render, Railway…) rodando `node server.js`.

## Tela de transmissão (OBS)

Os links prontos ficam na aba **Palco**, no fim da página.

- **Fonte de navegador (recomendado):** no OBS, adicione uma *Fonte de navegador*, cole o link com `?fundo=transparente&som=1`, tamanho **1920 × 1080**, e marque **"Controlar áudio pelo OBS"**. Os retratos, os dados, o chefe e os efeitos aparecem por cima da sua cena, com fundo transparente, e a música e os sons saem pelo OBS.
- **Captura de janela:** abra o link normal num navegador, aperte "Tela cheia" e capture a janela. Os botões de fundo (Escuro, Preto, Verde) somem sozinhos depois de 2 segundos parado. O fundo verde serve pra Chroma Key. Fora do OBS, o navegador só deixa tocar som depois de um clique: se aparecer o botão "Toque aqui para ativar o som", clique nele uma vez.

A tela de transmissão sempre mostra a visão do público: rolagens escondidas do mestre aparecem só como "rolou em segredo", resultados segurados ficam girando até o mestre revelar, e inimigos escondidos não aparecem.

**Som em dobro:** se o OBS estiver no mesmo computador em que você mestra, desligue o alto-falante (lá em cima) na página do mestre. Senão você ouve a música duas vezes, e o microfone pode pegar.

## Aba Palco (só o mestre)

Tudo que aparece e toca na transmissão fica aqui. Num computador, a aba abre em duas colunas, com a **prévia** do que o OBS está mostrando, sem som.

- **Ao vivo:** *Cortina* cobre a transmissão de preto com um texto ("Já voltamos"). *Tela limpa* esconde fichas, NPCs e iniciativa e deixa só a cena, o chefe e os efeitos.
- **Chefe:** escolha um inimigo e personalize o **sigilo** que gira atrás dele: forma (pentagrama, pentagrama invertido, hexagrama, heptagrama, octograma, eneagrama, triângulo, dois quadrados ou só anéis), quantidade de anéis, escrita no anel (glifos inventados, runas, o nome do chefe ou um texto seu), cor, cor da fase 2, velocidade, sentido, tamanho, brilho, pulsar, instável e pontos de energia. Dá pra subir uma **arte do chefe** (PNG sem fundo) e até um sigilo seu. Escolha a **música do chefe** e o **som da entrada**.
  - **Entrada do chefe:** a tela escurece, o sigilo se desenha, o chefe aparece com o título e o nome, a tela treme e a música começa. Dura uns 7 segundos, na transmissão e no celular dos jogadores. Depois ele fica no palco com uma barra de vida grande (no centro ou do lado, você escolhe em Visual).
  - **Fase 2:** acontece sozinha quando a vida cai até a porcentagem que você escolher, ou pelo botão. O sigilo troca de cor e fica instável, e aparece a frase da fase 2.
  - **Derrotar:** acontece sozinho com a vida em 0 (dá pra desligar). O sigilo quebra, o chefe se desfaz e a música dele para. **Encerrar** tira o chefe da tela e volta a música que tocava antes.
  - Os jogadores veem uma barrinha do chefe no topo do celular enquanto ele estiver em cena.
- **Destaque:** mostra um investigador ou NPC grande no meio da transmissão.
- **Letreiro:** texto de lugar e hora na transmissão (estilos dossiê, máquina de escrever, glitch e sangue). **Cartela:** título em tela cheia ("Capítulo 3"), também no celular dos jogadores.
- **Efeitos:** trovão, glitch, tremor, apagão, susto, vulto, olhos no escuro, sussurros, batidas na porta, explosão, coração, sangue na tela, vidro quebrando, tiro, flash, distorção, inverter cores, sino, passos, porta rangendo, respiração e **mensagem do além** (você escreve o texto). Escolha pra quem vai: todo mundo, só a transmissão, só os celulares ou um jogador só. Com a aba aberta, as teclas **1 a 9 e 0** disparam os principais.
- **Trilha sonora:** envie MP3, OGG, WAV, M4A ou FLAC (até 40 MB cada). Cada faixa é **música** (uma de cada vez, com repetição), **ambiente** (até 4 juntos, sempre repetindo) ou **efeito** (toca uma vez, pra quem você escolher). A música toca **no mesmo ponto** em todos os aparelhos com som ligado e na transmissão, e troca com fade. Tem volume por faixa e volume geral de música, ambiente e efeitos. Os jogadores precisam ligar o alto-falante no celular; o site avisa quando tem música tocando.
- **Clima e ambiente:** continua ligado até você desligar, dá pra misturar até 6, com intensidade fraca, média ou forte: chuva, tempestade com trovões, neve, neblina, vento, coração, brasas, incêndio, cinzas, estática, fita VHS, luz falhando, sangue escorrendo, escuridão, paranoia, espíritos, olhos no escuro, aurora, debaixo d'água, relógio (que bate o mesmo segundo pra todo mundo) e noite com grilos.
- **Dados e suspense:** escolha o suspense padrão. No **automático**, teste fácil rola rápido e teste apertado (chance entre 20% e 80%) ganha suspense; com chefe em cena sobe mais um nível, e quem está sem vida rola no dramático. Ele decide pela chance, nunca pelo resultado, então o suspense não entrega nada. **Tenso** tem coração batendo e o dado desacelerando; **dramático** escurece a tela com faixas de cinema, pousa um dado de cada vez, provoca em volta da DT e segura o fôlego antes de mostrar. **Segurar** deixa o dado girando na tela de todos até você revelar (normal ou "com drama").
- **Visual da transmissão:** filtro de cor (frio, quente, sépia, preto e branco, sangue, paranormal, visão noturna, fita VHS), posição dos investigadores (embaixo, em cima, na esquerda, na direita), tamanho, estilo (cards, só retratos, barras), posição do chefe, o que aparece (título, investigadores, NPCs, iniciativa, cena, pistas, dados, clima, aviso de turno) e quem aparece.
- **Mover elementos:** no cartão da prévia, toque em **Mover elementos** e a prévia abre grande. Arraste o que quiser pra qualquer lugar da tela: título, cada investigador, cada NPC, iniciativa, dados, chefe, letreiro, pista e mapa. A bolinha no canto muda o tamanho, os botões − e + também, e as setas do teclado ajustam fino (com Shift anda mais). O que ainda não está na tela (dados, chefe, letreiro, pista) aparece como um contorno pra você já deixar no lugar. **Automático** devolve um elemento pro lugar de sempre e **Voltar tudo pro automático** desfaz tudo. Muda na hora no OBS e fica salvo na mesa. **Pronto** ou Esc fecha.
- **Momentos:** salve o clima, o filtro, a música, os ambientes e a cena com um nome ("Porão", "Perseguição") e volte a tudo com um toque.

## Instalar como app no celular

O site vira um app com ícone e abre em tela cheia, sem a barra do navegador.

- **Android:** abra o site no Chrome e toque em **Instalar app** (aparece na tela inicial do site ou no menu ⋮). Pra virar app completo, o site precisa abrir por um link **https**, então use o link do túnel da Cloudflare. Pelo IP da rede (http) ele vira só um atalho.
- **iPhone:** abra no **Safari**, toque em **Compartilhar** e depois em **Adicionar à Tela de Início**. Funciona com qualquer link.

## O que tem

- **Sistemas:** Ordem Paranormal, D&D 5e, Clássico d20 ou um sistema seu (você escolhe o dado, se passa somando ou tirando abaixo, os atributos e as barras).
- **Retratos:** cada jogador sobe uma foto. Ela fica fria e tremendo quando o personagem está **abalado** (Sanidade pela metade), vermelha quando está ferido, cinza pulsando quando está morrendo e com glitch quando enlouquece (Sanidade em 0). Dá pra subir uma foto diferente pra cada um dos 5 rostos e forçar uma **expressão** na hora (o jogador pela ficha ou o mestre pelo card).
- **Cenas e mapas:** o mestre sobe imagens. Um **cenário** vira o fundo da tela de transmissão e aparece no celular de todos. Um **mapa** ganha tokens que dá pra arrastar (o jogador move o dele, o mestre move todos), com grade opcional e zoom no celular.
- **Inimigos e NPCs:** com imagem, vida, defesa, iniciativa e notas secretas. Ficam escondidos até o mestre revelar, e ele escolhe se os jogadores veem a vida em números, só a barra ou nada. Entram no mapa e na iniciativa com um toque, e qualquer um vira chefe.
- **Dados:** quem rola é o servidor, então ninguém consegue trapacear. O dado aparece grande na tela de todos, com suspense, crítico e desastre, e várias rolagens aparecem juntas. O mestre pode rolar escondido, escolher o suspense da própria rolagem e segurar o resultado.
- **Mestre:** pede testes (com suspense e segurar) e vê a chance de cada jogador passar, esconde a DT se quiser, tira e dá vida, rola iniciativa (a transmissão anuncia de quem é a vez) e mostra pistas (imagens) pra todos.
- **Sons:** efeitos e clima são sintetizados, sem arquivos. A trilha sonora é a que você sobe. Cada aparelho liga o som no próprio alto-falante e tem volume próprio, na aba Mesa.
- **Anotações** privadas de cada jogador.

## Mestre em outro aparelho

A mesa reconhece o mestre pelo navegador onde ela foi criada. Pra mestrar de outro aparelho, copie o **link de mestre** na aba Mestre (fim da página) e abra no outro aparelho. Não mande esse link pros jogadores.

## Onde ficam os dados

Cada mesa é salva em `dados/CODIGO.json`. As imagens (retratos, cenas, NPCs, arte do chefe) ficam em `dados/img/CODIGO/` e as músicas em `dados/audio/CODIGO/`. Pra fazer backup, copie a pasta `dados` inteira. Pra apagar uma mesa, apague o arquivo com o servidor desligado.

Pra guardar em outro lugar: `DADOS_DIR=/caminho/da/pasta node server.js`.

No app do PC, a pasta é `%APPDATA%\Mesa Viva\dados` (menu **Mesa → Abrir a pasta das mesas**). Pra levar as mesas do site pro app, copie o conteúdo da pasta `dados` antiga pra lá com o app fechado.

## Deixar rodando sempre (Raspberry/Linux)

```
sudo npm install -g pm2
pm2 start server.js --name mesa-viva
pm2 save && pm2 startup
```

## Para desenvolver

- `node server.js` liga só o servidor (o site continua funcionando sozinho, como antes).
- `npm install` e `npm run app` abrem o app do PC.
- `android/` é o app do celular (Kotlin, sem dependências). O GitHub compila tudo quando a versão do `package.json` muda; `node scripts/teste.js` é o teste rápido do servidor.
- `scripts/preparar-sons.sh` gera `public/sons/` a partir do banco de sons.

## Créditos

- Instrumentos: banco **FluidR3_GM** de Frank Wen, convertido por [gleitz/midi-js-soundfonts](https://github.com/gleitz/midi-js-soundfonts), licença [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
- Leitura de QR code no app Android: [jsQR](https://github.com/cozmo/jsQR), licença Apache 2.0.
- QR code: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) de Kazuhiko Arase, licença MIT.
