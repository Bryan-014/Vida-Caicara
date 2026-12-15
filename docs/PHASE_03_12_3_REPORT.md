# 03.12.3 — Protótipo veicular de debug

Data: 15/12/2026. Protótipo antecipado; a fase definitiva de veículos permanece no roadmap.

## Arquitetura e operação

`src/core/vehicles` separa configuração, estado da sessão, regras de controle, controlador Rapier, representação procedural, validação de posição, gerenciamento, câmera e corredor territorial. O Compacto 01 usa carroceria low-poly, quatro rodas visíveis, vidros, portas, faróis, lanternas e para-choques; a cor e o limite experimental são ajustados no F3. Há um veículo ativo por sessão. O gerenciador reserva recursos e libera a reserva ao remover ou desmontar. A física usa corpo dinâmico com CCD, massa de referência 1.100 kg, duas formas de colisão, quatro rodas por raycast, suspensão e passo de 1/60 s. Os controles são arcade, sem pretensão de simulação automobilística.

F3 permite spawn, remoção, reposicionamento, desvirar e diagnóstico de rodas, contato, suspensão, velocidade, posição, corpo e streaming. W acelera, S freia e depois engata ré, A/D esterçam, Espaço aciona freio de mão, E entra/sai, V muda câmera; R desvira apenas com F3 aberto. Entrada exige proximidade e baixa velocidade; saída exige menos de 0,8 m/s e posição livre. O corpo do personagem é desativado ao dirigir e restaurado ao sair. Teleporte de debug exige sair do carro. HUD e mapa/minimapa acompanham o veículo.

O centro do streaming usa a posição física do carro durante a condução. Um alvo à frente cresce com a velocidade (8–120 m); páginas e blocos DEM são solicitados antecipadamente. Antes de mover, um corredor amostrado verifica cobertura terrestre, DEM e colisores montados. Um gate físico interrompe a velocidade e informa o motivo quando a próxima região não está pronta. Água mapeada permanece vedada.

## Validação

`npm test`: 158 testes em 29 arquivos aprovados, incluindo 11 novos testes veiculares de regras, ciclo de vida StrictMode, física Rapier, spawn e corredor territorial. `npm run build`: TypeScript e Vite aprovados; aviso preexistente de chunk grande.

No navegador local, em Matinhos · Praia Central, o carro apareceu pelo F3, aceitou entrada por E, acelerou até 35 km/h, deu ré a 15 km/h, freou com Espaço e mudou direção. E recusou saída a 15 km/h; após parar, E restaurou o personagem a pé. Esc pausou e Continuar retomou. V alternou terceira e primeira pessoa. M abriu o mapa centrado no veículo, o zoom escolhido persistiu ao reabrir, e o teleporte de debug respondeu “Saia do veículo antes de teleportar.” A inspeção visual mostrou carroceria e rodas; o minimapa acompanhou a posição. A física automatizada confirmou colisão do chassi com uma parede fina em CCD.

## Limites e próximas verificações

Não foram feitos ensaio sustentado a 120 km/h, travessia visual de células/setores, comparação em todas as regiões, validação de inclinações no navegador ou benchmark de FPS com protocolo controlado. O teste de inclinação e rejeição de spawn inválido foi automatizado no Rapier. Colisões invisíveis, pontes, texturização, UVs, atlas cartográfico, raster urbano, vegetação 3D e benchmarks sustentados da 03.12.2 continuam pendentes. O protótipo é uma ferramenta de exploração técnica; não comprova a correção dessas pendências territoriais.

Para validar manualmente: abrir Matinhos, F3, Spawnar veículo, aproximar-se e E; dirigir com WASD, frear com Espaço, alternar V, pausar com Esc, abrir M, parar e sair com E. Repetir nos demais recortes, anotando posição, célula, velocidade, gate e último colisor ao encontrar falha.

## Correção de spawn e custo veicular — 15/12/2026

O desenvolvedor relatou spawn rejeitado em locais aparentemente válidos e queda aproximada de 60 para 2 FPS com um veículo. Esses números são observações, não benchmark controlado. A inspeção identificou duas causas concretas no código: o gate do veículo verificava até 120 m a cada passo físico, em amostras de 2 m e três faixas, repetindo consultas a páginas, DEM e células dezenas ou centenas de vezes por passo; e a busca de spawn avaliava apenas três posições em linha reta, parando na primeira falha de cada candidato sem explicar a razão. O custo exato dessas causas no FPS do computador do desenvolvedor ainda precisa ser medido.

O gate físico imediato agora consulta no máximo 12 pontos por verificação e reutiliza o resultado por até 120 ms ou 1 m de deslocamento; a antecipação distante continua a cargo do streaming limitado por orçamento. F3 mostra o tempo medido da verificação e do controlador, consultas e controladores Rapier ativos. A validação de spawn usa o apoio do raycast Rapier, amostras nas rodas, volume da cabine e filtro de obstáculos. Uma busca limitada testa 15 candidatos à frente e nas laterais. O painel distingue ausência de DEM, collider em preparo, falta de superfície, inclinação e espaço ocupado. A espera por preparo continua limitada a oito segundos; o corpo só é criado após validação.

Os testes automatizados adicionados cobrem limite de consultas, busca lateral e mensagem específica de DEM em preparo. Validação final desta continuação: `npm test` aprovou 160 testes em 29 arquivos; `npm run build` aprovou TypeScript e Vite, com o aviso já conhecido de chunk grande. Não houve benchmark A–F controlado nem validação visual pós-correção neste checkpoint; portanto, o retorno a 60 FPS e a travessia sustentada entre células/setores não são declarados. Para reproduzir A–F, manter mapa, spawn, preset, resolução, câmera e F3 constantes; registrar FPS/frame time, controlador/gate, corpos, colisores, células e HLOD sem carro, parado, ocupado, em movimento, após mudança de célula e após remoção. Repetir três vezes cada condição.

## Checkpoint A — desaceleração e drift (15/12/2026)

Causa confirmada no código: soltar W aplicava freio de roda 25, além do damping linear 0,12; Espaço aplicava freio 1.800 nas quatro rodas. Agora soltar W zera a força de motor e o freio; resistências de rolamento e aerodinâmica são forças físicas configuráveis. S mantém o freio convencional e a regra de só engatar ré em baixa velocidade. Espaço limita motor, aplica freio traseiro de 340 e reduz gradualmente a aderência traseira para 0,24, recuperando-a de forma progressiva. O controlador Rapier continua governando a trajetória. O F3 permite calibrar forças e aderências com limites e restaurar os padrões; mostra velocidade longitudinal/lateral, ângulo de derrapagem e forças aplicadas. A aceleração de 2.800 e a direção de 0,48 rad com redução por velocidade foram preservadas.

Os testes específicos de controle, Rapier e StrictMode passaram após atualizar a expectativa de freio de mão para deslizamento, sem parada instantânea. Ainda não há curvas medidas de 0–40/80 km/h nem validação manual do drift.

## Checkpoint B — diagnóstico territorial parcial

Os diagnósticos existentes medem FPS, frame time médio/P95/máximo, preparação geométrica, parse de JSON, HLOD e custo do controlador/gate. Não foi executado profiling de uma travessia com pico reproduzível nesta continuação; a origem dos travamentos ocasionais permanece indeterminada. Nenhum orçamento de streaming foi aumentado. O corte emergencial de velocidade pelo gate ainda existe e exige refinamento com evidência de comportamento em velocidade.

## Checkpoint C — auditoria inicial de pontes, sem publicação

Nos arquivos setoriais publicados há 7.497 vias no litoral conectado, 605 em Praia Central e 2.914 em Matinhos expandido; nenhuma entrada `roads` contém `bridge` ou `layer`. O contrato `MapRoad` e o exportador atual descartam essas tags. Portanto, a base em uso não distingue pontes, balsas, túneis e vias terrestres por metadados suficientes para gerar tabuleiros seguros. Não foi criada ponte nem alterado o gate aquático. A próxima ação necessária é auditar a fonte OSM original, preservar tags e geometria nos derivados, verificar traçado/acessos de Guaratuba e só então publicar malhas e colisores com validação nas duas margens.

## Checkpoint A — correção da oscilação (15/12/2026)

Causa confirmada por teste Rapier: a resistência introduzida no checkpoint anterior usava `addForce` a cada passo, acumulando uma força persistente. Em um ensaio de 30 s parado e 3 s de aceleração, a velocidade ficou em apenas 0,17 m/s apesar do acelerador; o carro deslocou aproximadamente 0,65 m. Além disso, a componente constante de rolamento não era limitada pelo momento longitudinal perto de zero, podendo inverter o sinal num único passo.

A resistência agora é aplicada como impulso de um único passo (1/60 s) e limitada ao momento longitudinal disponível. Rolamento só atua com contato de roda; aerodinâmica continua proporcional ao quadrado da velocidade. O motor permanece zerado sem W/S e os parâmetros de aceleração/direção foram preservados. Testes executam o Rapier por 1.800 passos (30 s) em repouso e depois aceleração/desaceleração, verificando ausência de inversão repetida por resistência. Não houve validação visual manual desta correção. Ainda falta teste físico de rampa e curva de drift com captura comparável.

## Checkpoint B — recuperação de atributos de ponte

Os snapshots OSM autorizados ainda estão em `cache/corridor`. A inspeção encontrou, por exemplo, 237 elementos com `bridge` em `atlas-rect-0`, 38 em Pontal e 13 na Ilha do Mel (contagens brutas com sobreposição possível, não quantidade de pontes distintas). `MapRoad`, `build_map.py` e `corridor_export.py` agora preservam `bridge`, `bridge:structure`, `layer`, `level`, `tunnel`, `ele`, `incline` e ID OSM quando presentes. Os derivados publicados ainda não foram regenerados; nenhuma ponte ou travessia foi implementada. Antes disso, é necessário deduplicar feições, verificar acessos/elevações e criar tabuleiros com colisores e gate em 3D. Guaratuba ainda carece dessa validação.

O profiling dos travamentos ocasionais segue pendente; nenhum orçamento de streaming foi alterado.
