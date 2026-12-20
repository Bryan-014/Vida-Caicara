# 03.12.5 — Veículos de Emergência e Sistema Inicial de Aeronaves

Estado em 17/12/2026: **checkpoint em andamento**. Os novos veículos são experimentais no F3. Build e regras puras não equivalem ao aceite de pilotagem.

## Diagnóstico dos modelos e preparação

Os GLBs recebidos ficam preservados em `/home/ti/Downloads`. A viatura original tem 43,9 MiB, 945.643 triângulos e seis nós: carroceria, quatro rodas e um fragmento de um triângulo. O helicóptero original tem 64,7 MiB e 1.547.225 triângulos; `MainRotor` é separado da fuselagem, com translação própria e escala 0,018165. A hélice traseira permanece integrada à fuselagem. Os dois modelos têm três texturas de 4096². A orientação e o encaixe visual foram inspecionados no navegador; o mapeamento das rodas e sentido de avanço foram ajustados. Ainda é necessária revisão artística do modelo no Blender.

`tools/prepare_vehicle_glb.py` gera GLBs independentes com Meshoptimizer, remoção do triângulo residual, nomes estáveis, UVs originais e texturas reduzidas. O agrupamento espacial anterior misturava UVs e causou os artefatos vistos no jogo; foi retirado do runtime. O script não altera os originais. Em runtime, Drei carrega os GLBs de modo assíncrono e em cache; cada instância clona a cena e compartilha geometria/material. Os colliders Rapier são cuboides simples.

| Modelo | Original | Próximo, UV preservado | Distante procedural |
|---|---:|---:|---:|
| Viatura | 43,9 MiB; 945.643 tri. | 5,9 MiB; 115.087 tri.; 1024² | 164 tri. após 120 m |
| Helicóptero | 64,7 MiB; 1.547.225 tri. | 21,2 MiB; 420.223 tri.; 1024² | 284 tri. após 180 m |

As metas de polígonos não foram atingidas porque a geometria original possui muitas descontinuidades e o simplificador preserva os UVs. O LOD 3 é uma silhueta procedural bem abaixo do orçamento sugerido; LODs intermediários com textura estão pendentes. Meshoptimizer é usado para simplificação, mas não para compressão de buffers; Draco e KTX2 também estão pendentes. As prévias isoladas mostraram pintura e vidros contínuos em ambos os modelos. O helicóptero próximo ainda é pesado e precisa de reexportação ou retopologia para produção.

## Arquitetura e funcionalidades implementadas

- `VehicleConfig` define Compacto 01, viatura e helicóptero. A viatura reutiliza controlador Rapier, tuning, câmera, entrada/saída e gate territorial do Compacto. Os quatro pivôs de roda são reconstruídos pelo centro geométrico de cada peça e seguem esterçamento e rotação do controlador. O carro original permanece disponível.
- A viatura recebe giroflex com material emissivo e luz pontual no preset acima de baixo, faróis e lanternas visuais, além de sirene procedural espacial. Estados de giroflex, sirene e faróis persistem enquanto a viatura permanece spawnada e são liberados na remoção.
- O helicóptero usa corpo rígido dinâmico Rapier e colliders simplificados. Sustentação orientada, arrasto proporcional à velocidade, comando de pitch/roll/yaw com estabilização, rampa de rotor e perda gradual de sustentação estão implementados. O rotor principal usa somente o nó `MainRotor` exportado. Há câmera de terceira pessoa, holofote inicial, luzes de navegação estáticas e áudio procedural de rotor. O streaming recebe uma posição à frente e congela deslocamento horizontal quando o setor/colisor necessário não está pronto.
- A sustentação de hover foi alinhada à gravidade de 18 m/s² configurada em `GameWorld`; uma inspeção inicial no navegador detectou que o valor terrestre de 9,81 m/s² impedia a decolagem.
- HUD mostra velocidade, altitude absoluta, AGL aproximada via raycast do colisor, velocidade vertical, rotor, motor, sustentação e holofote. O painel F3 permite escolher um dos três modelos, spawn, remoção e reposicionamento.

## Controles

E mantém entrada/saída. Viatura: WASD, Espaço, L faróis, G giroflex, H sirene. Helicóptero: WASD inclinação, Q/F yaw (E ficou reservado para interação), Espaço/Ctrl sustentação, I motor, L holofote. F ativa voo de depuração somente a pé com F3 aberto. As ações da aeronave são campos do runtime; a interface móvel de pilotagem ainda não existe.

## Validação feita

O build de produção passou; a suíte terminou com **179/179 testes** em 34 arquivos. Os testes novos verificam rampa do rotor, sustentação nula com rotor parado, direção da sustentação, proporcionalidade com o passo e equivalência com a gravidade do mundo. Um teste Rapier independente confirmou subida com coletivo alto e descida sem rotor. No navegador local, o F3 apresentou ambos os modelos e os dois fizeram spawn com corpo Rapier sem erro de console após correção de uma falha do visual padrão. A viatura mostrou contato das quatro rodas. O jogador entrou no helicóptero e o motor acelerou de 0 a 100% em aproximadamente quatro segundos. Foram observados artefatos nos modelos e um spawn urbano do helicóptero perto de uma fachada; a checagem de espaço foi ampliada depois disso. O FPS do navegador integrado variou muito enquanto o mapa carregava; nenhuma amostra daqui é benchmark controlado.

Depois da correção de gravidade, o setor conectado ainda preparava muitos recursos e a automação do painel F3 expirou ao tentar repetir o spawn. A decolagem no jogo após essa correção **não foi validada**; o teste Rapier confirma somente a regra física isolada.

Correção posterior: ligar o helicóptero falhava em navegadores cujo `AudioListener` não possui `positionX/Y/Z`. `VehicleAudio` agora usa `setPosition` nesses navegadores e evita falha se nenhum método estiver disponível. Testes unitários cobrem ambas as variantes; a reprodução no navegador do usuário ainda precisa de confirmação. Os dois GLBs próximos foram refeitos com UVs originais e conferidos na prévia isolada, eliminando as manchas e os fragmentos mostrados nas capturas enviadas.

## Pendências para aceite

Velocidade de cruzeiro revisada para aproximadamente **250 km/h**: com comando direcional e motor em regime, o arrasto horizontal aplicado pelo controle cai para 0,025 s⁻¹; ao soltar os comandos, volta para 0,28 s⁻¹. A inclinação máxima e a sustentação permanecem iguais. A combinação diagonal de pitch e roll é normalizada e a velocidade horizontal é limitada a 250 km/h. Um teste Rapier de 30 s verifica cruzeiro entre 245 e 251 km/h e desaceleração após soltar os comandos. A aferição no jogo, com taxa de quadros normal, continua recomendada.

Revisão de velocidade e travessia aérea: a inclinação máxima de comando subiu para 0,38 rad e o arrasto horizontal caiu para 0,28 s⁻¹; no teste Rapier, o helicóptero alcançou mais de 20 m/s mantendo altitude. O alvo de preparação territorial agora fica aproximadamente seis segundos à frente do movimento, enquanto o gate de deslocamento verifica a posição próxima. Acima do solo, ou durante a subida comandada com rotor acelerado, a aeronave consulta o gate de voo, que permite sobrevoar água e dispensa colisores terrestres no destino imediato. A checagem ainda respeita os limites do DEM. O gate terrestre da caminhada e dos carros não foi alterado. O build passou e a suíte terminou com **186/186 testes** em 35 arquivos. A travessia de rios em sessão completa ainda precisa de validação visual.

Revisão da hélice principal: após relato de que ela parecia imóvel no jogo, o nó original `MainRotor` passou a ser separado explicitamente da cena clonada e montado como objeto próprio no grupo detalhado. Sua rotação é acumulada por quadro e o ângulo visual aparece no F3 para diagnóstico. A prévia isolada confirmou que o nó contém as pás originais; a fuselagem isolada não contém outra cópia das pás principais. O build e os **183 testes** passaram. O navegador integrado executou o jogo a cerca de 1 FPS durante a tentativa de verificação visual, portanto a aparência da rotação em voo ainda requer conferência em uma sessão com taxa de quadros normal.

Correções de pilotagem em 17/12/2026: o giro visual das quatro rodas da viatura foi invertido para acompanhar o sentido de deslocamento. O helicóptero recebeu controle angular estabilizado, arrasto horizontal e vertical e compensação da perda de sustentação em inclinações moderadas. As malhas luminosas adicionais que apareciam soltas foram removidas; as fontes de luz ficam junto aos modelos. As pás extras foram removidas e o nó original `MainRotor` foi isolado e confirmado em rotação na prévia local. O GLB recebido expõe apenas dois nós, `MainRotor` e fuselagem; a hélice traseira faz parte da malha da fuselagem e não possui pivô próprio neste arquivo. O usuário pediu para deixar a hélice traseira sem animação. O build passou e a suíte chegou a **183/183 testes** em 35 arquivos. A conferência visual em jogo ainda precisa ser feita.

- Pilotar e registrar decolagem, hover, todas as direções, pouso, saída, colisões e perda de sustentação em voos longos. Verificar limites e tuning com passos de física distintos e em hardware alvo.
- Validar entrada/saída, frenagem, ré, derrapagem, luzes e áudio dos dois veículos em sessão completa, inclusive controles móveis. A câmera em primeira pessoa do helicóptero e a hélice traseira independente não estão implementadas.
- Fazer reexportação ou retopologia dos GLBs para atingir o orçamento sem degradar UVs, criar LODs intermediários com textura, aprimorar o LOD distante e aplicar compressão GPU apropriada. Medir tempo de carregamento e memória reais, além de imagens comparativas controladas.
- Executar matriz de benchmark sem veículo, viatura parada/dirigindo/luzes, helicóptero em solo/voo baixo/alto e múltiplos veículos. O gerenciador atual suporta apenas um veículo por sessão.
- Melhorar a checagem de espaço de spawn do rotor, o carregamento antecipado de colliders e a seleção de LOD/preset para visão aérea. Testar travessias de células e altitudes elevadas.
- Integrar controles touch/gamepad, parâmetros de física do helicóptero e telemetria detalhada ao F3. Preparar áudio definitivo licenciado e luz anticolisão intermitente.

## Como testar manualmente

Abra o jogo, pressione F3, escolha o modelo e use **Spawnar veículo**. Aproxime-se e pressione E. Na viatura, teste WASD, Espaço, L, G e H; saia parado com E e confira se as luzes permanecem. No helicóptero, pressione I, aguarde o rotor atingir 100%, suba com Espaço, use WASD e Q/F, desça com Ctrl, pouse e saia com E. Observe HUD, F3, erros de console e streaming ao cruzar células. Repita no preset baixo e alto e registre FPS, frame, draw calls, triângulos e memória por 30 s em cada cenário.
