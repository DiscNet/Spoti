# Movimento do personagem

A simulação avança a 60 Hz. O módulo `fixed-motion.js` usa Q32.32 com eixo Y para cima nos cálculos de salto, gravidade, controle aéreo, deslocamento e atenuação dos impulsos externos. A conversão para as coordenadas do Canvas acontece na saída de cada cálculo. O estado enviado aos convidados contém apenas números.

O salto preserva a velocidade tangencial em `selfImposedVelocity`. O movimento da plataforma e os impulsos externos ficam em outro canal. No primeiro passo, o deslocamento inclui o afastamento da superfície. A gravidade começa no segundo passo. No espaço, a gravidade do personagem e a velocidade de saída do dash caem pela metade. O alcance do dash permanece em 13 unidades.

## Verificação

Execute `node --test tests/jelly-fidelity.test.mjs` na raiz do projeto. O teste compara o SHA-256 de 1.440 amostras com a referência calculada separadamente a partir de `PlayerPhysics.Jump`, `AddGravityFactor` e `AirealMovement` do material fornecido. Cada amostra contém quatro inteiros Q32.32 na ordem `[vx, vy, x, y]`, em coordenadas do jogo, serializados em JSON sem espaços nem separador entre amostras.

Há seis combinações de normal e velocidade inicial, dois níveis de gravidade e 120 passos por combinação. O teste repete a comparação em quatro escalas do Canvas. Ele isola o voo livre. O contato entre corpos, a corda e a resolução de colisões são simulados no navegador e têm testes de comportamento separados. Uma partida completa em Unity não faz parte dessa comparação.
