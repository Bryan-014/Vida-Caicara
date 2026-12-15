## Materiais terrestres — fase 03.12.1 · 14/12/2026

Cobertura geográfica aplicada diretamente ao DEM e panorama, sem os polígonos verdes independentes; materiais compartilhados de vias/edifícios e máscaras offline para os três recortes. Oceano, escala e física preservados. Guaratuba ganhou ocupação regional derivada dos footprints; o relevo continua podendo ocultá-la. **Implementação disponível, aceite visual e benchmark sustentado pendentes.** Verificação final: 146 testes frontend, 41 Python e build aprovados. A autorização desta etapa não encerra a Fase 04. [Relatório e roteiro de validação](docs/PHASE_03_12_1_REPORT.md). As notas abaixo são históricas.

## Retomada do roadmap 1.3 — 14/12/2026

O [roadmap mestre](docs/ROADMAP.md) distingue o pacote territorial dos relatórios da fase de controles. A retomada preserva arrays de categorias inalteradas, atualiza somente pais HLOD modificados e mantém o cache de detalhes entre publicações. Validação: 114 testes frontend, 36 Python e build aprovados; ensaio CPU reutiliza 50 de 51 pais ao adicionar uma célula. Isso não comprova ganho de FPS. DEM em blocos, integração regional e oceano continuam pendentes. Detalhes no [relatório territorial](docs/PHASE_04_REPORT.md).

## Checkpoint Fase 04 — 13/12/2026

A Fase 04 está **parcial**, com piloto de streaming nos dois recortes de Matinhos. A sessão baixa uma base DEM/hidrografia e páginas de 800 m por categoria, com prioridades, cancelamento e limite residente. Água mapeada ganhou classificação/animação simples; mapa/minimapa têm seleção por escala/viewport; teleporte aguarda dados essenciais. As outras quatro regiões e o oceano ainda não foram integrados. Texturização definitiva e gameplay não foram iniciados.

`npm run geo:streaming` regenera os recursos locais; `npm run benchmark:streaming` executa ensaio CPU, sem medir FPS. Validação final: 109 testes frontend, 36 Python e build aprovados, com aviso de bundle grande. Não há aceite de desempenho sustentado. Leia [o checkpoint e as instruções de retomada](docs/PHASE_04_REPORT.md) e [as ferramentas de debug](docs/DEBUG_TOOLS.md). Os textos históricos abaixo descrevem fases anteriores; este estado prevalece.

  # Vida Caiçara
  
  Vida Caiçara é um protótipo de mundo aberto 3D low-poly inspirado no litoral do Paraná. A Fase 02 refinou o personagem, a resposta de movimento e a pequena área costeira demonstrativa. O cenário é ilustrativo e não representa dados geográficos reais.
  
  ## Tecnologias
  
  - React, TypeScript e Vite
  - Three.js, React Three Fiber e Drei
  - Rapier por `@react-three/rapier`
  - Vitest para regras independentes de renderização
  
  ## Requisitos e execução
  
  Requer Node.js 20.19+ ou 22.12+ e npm.
  
  ```sh
  npm install
  npm run dev
  ```
  
  Validação: `npm test` e `npm run build`.
  
  ## Controles
  
  | Ação | Desktop | Toque |
  |---|---|---|
  | Mover | W A S D ou setas | Joystick esquerdo |
  | Correr | Shift | Segure Correr |
  | Pular | Espaço | Pular |
  | Câmera | Mouse capturado | Arraste no lado direito |
  | Alternar perspectiva | V | Câmera |
  | Pausar | Esc ou botão | Botão de pausa |
  | Abrir/fechar mapa OSM | M ou clique no minimapa | Toque no minimapa |
  | Painel de depuração | F3 | — |
  | Ativar/desativar voo | F com painel aberto | Botão no painel |
  
  Clique na cena para capturar o mouse; Esc pausa e libera a captura. Joystick e área da câmera aceitam multitouch.
  
  O minimapa OSM fica no canto superior direito. O controle **N fixo / Jogador ↑** alterna sua orientação. No mapa ampliado, arraste para mover, use a roda ou os botões para zoom e **Centralizar no jogador** para retornar. A sessão fica pausada enquanto o mapa completo está aberto. Camadas podem ser ligadas e desligadas no painel lateral.
  
  O painel de depuração aparece somente durante uma sessão com **F3**. Com ele aberto, **F** alterna voo livre: W/A/S/D deslocam na direção da câmera, Espaço sobe, Ctrl desce e Shift dobra a velocidade escolhida. Os presets vão de 1× a 50× (base de 5 m/s); ao sair do voo, o rigid body dinâmico e a gravidade são restaurados e o jogador retorna ao spawn seguro. O painel também exibe coordenadas, permite alternar câmera e minimapa e teleportar ao spawn.
  
  ## Estrutura
  
  - `src/core`: runtime, entrada, movimento, física, câmera e modelo/animação procedural.
  - `src/world`: cenário demonstrativo e contrato de setores de mapa.
  - `src/interface`: menus, HUD e controles de toque.
  - `src/shared`: tipos e configurações comuns.
  - `docs/ARCHITECTURE.md`: limites dos módulos e decisões técnicas.
  
  ## Estado atual
  
  A Fase 01 continua disponível: menu, sessão jogável, física Rapier, câmera em primeira/terceira pessoa, opções de qualidade e contrato de mapas por setor. A Fase 02 adiciona um personagem humanoide adulto low-poly com cabeça, traços faciais, tronco, roupa, braços, mãos, pernas e calçados. O rig visual está separado do rigid body e anima idle, caminhada, corrida, salto, queda e aterrissagem usando estado real da física. A locomoção agora acelera e desacelera gradualmente, com buffer de pulo e tolerância curta ao sair do chão.
  
  O ambiente ganhou fachadas com telhados de duas águas, janelas e sacadas; cruzamento, faixa de pedestres, bancos, lixeiras, palmeiras instanciadas, árvores tropicais, arbustos e oceano com ondulação leve. O carregamento do mundo 3D é adiado até iniciar uma sessão.
  
  O setor Praia Central reúne 605 vias, 2.532 footprints (32 OSM + 2.500 Microsoft), 11 áreas verdes, 9 geometrias de água e 71 POIs. A opção Faixa Urbana Expandida cobre 62,2482 km² e contém 2.914 vias, 15.027 footprints (344 OSM + 14.683 Microsoft), 128 áreas verdes, 92 geometrias de água e 172 POIs. Ambos usam Copernicus GLO-30 em EPSG:31982. Veja [docs/GEODATA.md](docs/GEODATA.md) para regeneração, fontes, limitações e atribuições.

  A Fase 03.3 publica e torna selecionável a Faixa Urbana Expandida com extração OSM real, DEM e footprints Microsoft; Praia Central mantém sua origem e continua disponível. A Fase 03.4 organiza a renderização por células de 800 m, aplica LOD e descarte de células por distância, divide o terreno em blocos com resolução visual escalonada e limita os colliders de edifícios às células próximas. A Fase 03.4.1 adiciona frustum culling conservador por bounds de célula, contadores normalizados por frame e temporização CPU da atualização de visibilidade/LOD; o painel F3 permite comparar o culling celular ligado/desligado sem persistir a opção. A Fase 03.4.2 mede separadamente resposta, leitura e parse do JSON e o custo de particionamento, evita reconstruir os mesmos edifícios no LOD médio para a colisão e adiciona `npm run benchmark:spatial` para comparar células de 400, 800 e 1.200 m nos dados dos dois setores. Esse benchmark mede particionamento CPU, não FPS ou GPU; confira os limites e resultados em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). A Fase 03.4.3 adiciona controles temporários de camadas, visibilidade separada da física, perfil CPU/GPU quando suportado e captura de benchmark no F3 (5 s de aquecimento + 10 s × 3 repetições por configuração). A captura exige pelo menos 15 das 20 janelas esperadas em cada repetição; o painel marca e oculta resultados subamostrados. O procedimento e os limites das medições estão em [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Baixa, Média, Alta e Ultra controlam distância e qualidade; o controle independente de visibilidade cobre 700–6.500 m. O runtime ainda carrega um setor por vez: isso prepara o particionamento futuro, mas ainda não implementa streaming de setores. Consulte também [docs/GEOGRAPHIC_EXPANSION_AUDIT.md](docs/GEOGRAPHIC_EXPANSION_AUDIT.md) para auditoria, fontes e limitações geográficas.
  
  A Fase 03.1 adiciona minimapa e mapa ampliado SVG a partir do setor carregado, simbologia por classe de via/superfície e árvores low-poly esparsas instanciadas somente em polígonos OSM adequados. A Fase 03.2 classifica edifícios pelos valores OSM disponíveis, diferencia paletas e telhados residenciais em footprints compactos, acrescenta fachadas decorativas instanciadas e agrupa as vias em poucas malhas por material. A Fase 03.2.2 drapeia as vias nas facetas do collider DEM. A Fase 03.3 acrescenta footprints Microsoft sem inventar tipo/altura, remove duplicações com OSM e agrupa as malhas/collider estáticos dos edifícios por material.
  
  O recorte expandido ainda não contém face oceânica fechada: as águas OSM exportadas são rios, canais e corpos mapeados, sem polígono marítimo sintético. Footprints Microsoft não trazem uso nem altura medida e recebem apenas altura visual padrão identificada como estimativa. O DEM é um modelo de superfície (DSM), não um modelo de terreno nu (DTM), e superfícies de via ausentes continuam com simbologia padrão. Veja [docs/GEODATA.md](docs/GEODATA.md).
  
  Ainda não implementados: modelos GLB e animações importadas, streaming de setores, áudio, modos Sandbox/História completos, salvamento, NPCs, veículos, economia e multiplayer. O controle de volume está preparado, mas sem áudio para controlar. A opção de esquema alternativo de controles está identificada como indisponível.
  
  ## Próximas fases sugeridas
  
  1. Ajustar a sensação de movimento e as poses com feedback de jogadores em desktop e aparelhos móveis reais.
  2. Trocar o rig provisório por um modelo GLB mantendo o contrato de movimento e animação.
  3. Melhorar a representação de vias e costa no setor OSM real.
  4. Introduzir interação e salvamento local antes de iniciar os modos de jogo.

## Vida Caiçara — fase 03.5

O nome público oficial é **Vida Caiçara** desde 13/12/2026 (anteriormente Caiçara Life). Preferências continuam na chave `caicara-settings`, preservando compatibilidade. Roadmap integral: [docs/ROADMAP.md](docs/ROADMAP.md); visão de produto: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

O HLOD seleciona representações por relevância e tamanho aparente, com distância 3D e influência da altitude. Detalhes próximos têm cache limitado; volumes distantes usam instancing e ocupação agregada provisória. Física mantém colisões próximas mesmo atrás da câmera. F3 inclui comparação com a representação anterior, métricas HLOD e posições de inspeção aérea. Fechar F3 permite continuar o benchmark sem painel; opções temporárias são restauradas no menu/troca de mapa. O slider de densidade distante complementa presets e distância de visão.

`npm run benchmark:hlod` gera a comparação determinística de seleção CPU, sem medir FPS. Para captura no mundo completo, rode o Vite e abra `/tools/browser/hlod-benchmark.html`: câmera 1280×720, DPR1, preset Médio, visibilidade 6.500 m, anterior/HLOD, três repetições de 5 s de aquecimento + 10 s de coleta. Essa página de desenvolvimento não entra no build de produção. Resultados e limites: [relatório da fase 03.5](docs/PHASE_03_5_REPORT.md). A fase 03.6 aguarda validação do desenvolvedor.

## Protótipo veicular de debug — 03.12.3

No F3, use **Spawnar veículo**; aproxime-se e pressione E. WASD dirige, Espaço freia, V alterna a câmera e E sai após parar. O painel permite remover, reposicionar e desvirar o Compacto 01. Trata-se de um protótipo técnico antecipado; confira [o relatório](docs/PHASE_03_12_3_REPORT.md) para validação e limites.
