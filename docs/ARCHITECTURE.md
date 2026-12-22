## Streaming territorial 03.12.4 / 01.4.9 — deltas e perfil por etapa

`WorldStreamCache` mantém um `TerritoryDeltaRegistry` de páginas residentes por ID, célula, categoria e hash da revisão. Adição e remoção invalidam apenas a visão agregada da categoria afetada; células e categorias restantes conservam suas referências. O adaptador ainda entrega `MapSector` a `GameWorld`, portanto a migração da cena React por célula continua pendente. Seleção, admissão e preparação de páginas compartilham o orçamento suave de `PreparationBudget` com publicação, geometria e colisores; tarefas essenciais ao início/teleporte e tentativas adiadas têm prioridade. O orçamento não mede nem limita uploads GPU e operações indivisíveis.

Cada worker viário mantém o DEM base e até 64 blocos locais; `WorldWorkerPool` transfere somente blocos novos relevantes às vias da tarefa. `VCRD1` é um piloto binário offline de malha estrutural de uma página, com paridade de floats, ainda fora do gameplay. O benchmark exporta tempos por etapa; `renderToLayoutWall` é intervalo decorrido, enquanto o React Profiler informa duração de render ativo de `LoadedMap`. [Medições, cobertura e pendências](PHASE_03_12_4_PART_04_9_REPORT.md).

## Streaming territorial 03.12.4 / 01.4.8 — piloto offline de árvores

Os três manifestos de streaming publicados identificam um piloto `treePilot` versão 1, seed `fnv1a-lcg-v1` e hash SHA-256 da fonte geográfica. O gerador offline executa o amostrador original no setor completo; o empacotador Python anexa as posições às páginas imutáveis de vegetação. A página e o manifesto são validados antes da integração. `WorldStreamCache` conserva a referência da lista de árvores enquanto a residência de vegetação não muda, independentemente de páginas de vias, edifícios ou POIs. `SpatialBuildings` recebe essas posições já calculadas e as reparte pelas células visuais reais; não executa o amostrador global no render dos mapas publicados. Regerar as páginas exige `npm run geo:trees` após alterar a fonte geográfica.

O trace de 21,89 s do Chrome em desenvolvimento confirmou a geração global em seis tarefas >1 s. `updateSpatialSnapshot` agora guarda fragmentos por categoria: uma página de vegetação não percorre feições de vias e edifícios, e somente células com contribuição alterada são mescladas. Uma mudança dentro de uma categoria ainda percorre suas feições residentes; orçamento de GPU/colliders e comparação no build de produção permanecem pendentes. `buildRoadNeighborhoods` ignora mudanças apenas em vegetação/POI/árvores quando suas dependências próprias são idênticas. O minimapa reutiliza os caminhos SVG entre seleções espaciais e o F3 permite captura com painel oculto sem reduzir timestamps brutos. [Evidência e limites](PHASE_03_12_4_PART_04_8_REPORT.md).

## Materiais 03.12.1 — estado vigente

`SurfaceMaterials.tsx` compartilha máscara de albedo georreferenciada e detalhe repetível entre DEM/panorama, com referência por setor/preset, cancelamento, fallback e descarte tolerante a StrictMode. Os materiais não modificam posições nem física. Polígonos verdes independentes foram retirados; árvores próximas permanecem. Rasters locais conservam somente ocupação urbana/vias/água. `FinishMaterial` agrupa acabamentos por cor/tipo. A máscara regional persiste mesmo sem páginas detalhadas, sem ampliar os raios de streaming. [Arquitetura, orçamento e limitações](PHASE_03_12_1_REPORT.md). Os parágrafos históricos abaixo não substituem esse estado.

## HLOD incremental — 14/12/2026

`WorldStreamCache` mantém identidade dos arrays por payload/categoria. `updateUrbanSnapshot` é uma transformação pura: reaproveita preparação por objeto de origem, compara membros por pai e recria apenas folhas dos pais alterados. HLOD usa snapshot comprometido no layout effect, cache geométrico por setor e chaves de versão por objeto para não reutilizar uma malha de dados antigos com o mesmo ID. Grupos retêm bounds em WeakMap; histórico de seleção é podado por IDs residentes. As feições baixadas são tratadas como imutáveis; correções devem criar nova versão, não mutá-las in-place.

O cache continua limitado a 96 entradas; dados descarregados saem do snapshot. A comparação percorre residentes e o particionamento espacial das outras camadas ainda recompõe globalmente. Não declarar streaming regional concluído. [Medição e limites](PHASE_04_REPORT.md).

# Atualização Fase 04 — streaming piloto

A sessão geográfica normal usa `StreamedGeoWorld` → `WorldStreamCache` → `LoadedMap`. A base por recorte retém DEM/água/origem e vias principais de mapa; edifícios, vias, vegetação e POIs chegam em páginas independentes de 800 m. A propriedade única de feições e seus bounds completos preservam continuidade sem clipping adicional. Fonte monolítica permanece só para regeneração/compatibilidade.

Cache reserva 72 páginas/24 MiB estimados, duas requisições concorrentes, quatro admissões por tick de 200 ms. Publicação agrupada de detalhes; dados físicos têm prioridade do jogador e destino, independente de câmera. Cleanup cancela requests e remove payloads; montagem mantém proteções Rapier. DEM integral e reconstrução de particionamento ainda limitam a escala: isto não é streaming regional concluído nem teto de memória GPU.

`Hydrography` compartilha classificação com teleporte; `WaterMaterial` anima sem render adicional; `MapSelection` limita o SVG. Raster existente cobre distância com orçamento próprio. Não há floating origin novo porque o piloto conserva os recortes/origem; extensão regional ainda requer medir precisão. Workers não foram introduzidos sem ensaio de benefício.

[Decisões e limites detalhados](PHASE_04_1_REPORT.md), [validação](PHASE_04_5_REPORT.md). As seções históricas abaixo não descrevem o carregamento atual.

# Arquitetura inicial

## Limites

`src/core` contém runtime e simulação, sem depender de estado React por quadro. `GameRuntime` guarda entrada, orientação da câmera e configurações mutáveis. A interface React trata menus, HUD e configurações. Componentes da cena atualizam estruturas e referências no loop do R3F.

`src/world/demo` concentra a área de demonstração, separada do contrato de carregamento geográfico. `src/interface` organiza navegação e superfícies de toque. `src/shared/types` mantém contratos comuns pequenos.

## Entrada e movimento

O teclado e o joystick escrevem eixos analógicos comuns no runtime. Mouse capturado e área de arrasto móvel alteram yaw/pitch. `getMovementVector` transforma entrada em direção relativa à câmera e normaliza diagonais. A aceleração exponencial no jogador aproxima a velocidade desejada e reduz a velocidade gradualmente ao soltar os controles.

## Física e personagem

`Player` mantém um rigid body dinâmico Rapier com cápsula. Gravidade e colisões continuam independentes do personagem visual. Um raycast curto identifica o chão; o salto inclui buffer de entrada e breve coyote time. Velocidades horizontais usam aceleração/desaceleração, e o rigid body não inclina ao colidir.

`PlayerCharacter` constrói cabeça, pescoço, tronco, roupa, braços articulados, mãos, pernas e sapatos com geometrias low-poly. O componente recebe apenas uma referência com estado resolvido pela física; não altera o rigid body. Essa fronteira permite substituir o rig procedural por GLB/`AnimationMixer` mais tarde.

`resolveAnimationState` seleciona idle, walking, running, jumping, falling ou landing a partir de contato com o solo, velocidade vertical/horizontal, comando de corrida e janela de aterrissagem. A animação articula braços, antebraços, pernas, canelas, tronco e cabeça. Walking/running só ocorre com deslocamento medido.

## Câmera

`FollowCamera` acompanha uma âncora do corpo físico, interpola a posição nas duas perspectivas e reduz a distância de terceira pessoa ao detectar geometria entre o alvo e a câmera. A primeira pessoa usa a altura dos olhos e esconde o modelo visual. Yaw/pitch vivem no runtime e a transição permanece suave.

## Mundo e mapas

`DemoWorld` compõe terreno, rua, cruzamento, calçadas, casas, vegetação e costa. Telhados gable e detalhes arquitetônicos variam entre os edifícios. Palmeiras, copas e arbustos usam `InstancedMesh`; oceano usa uma malha subdividida pequena, com deslocamento vertical sutil de vértices.

O contrato `MapSector`, `MapLoader` e `JsonMapLoader` descreve setores JSON com edifícios, vias, áreas verdes, água e POIs. `tools/geo-pipeline` obtém OSM, recorta contra o setor projetado em EPSG:31982 e exporta coordenadas locais em metros. Como o setor UTM não é perfeitamente alinhado aos eixos, os limites locais são guardados para posicionar o piso e seu collider sem deslocar a origem sudoeste. `GeoWorld` agrupa as vias em malhas por cor/material, extruda footprints e usa colliders hull Rapier nas construções. `MapBuilding` preserva `buildingType` e `levels`; `classifyBuilding` e a paleta visual consomem somente o tipo OSM conhecido, com telhado de duas águas restrito a edifícios residenciais de footprint compacto. Janelas e portas decorativas são agrupadas em dois `InstancedMesh`, mantendo apenas detalhe visual sem adicionar colliders. `MapRoad.surface` preserva a tag quando existe. O cenário demonstrativo permanece separado e selecionável. Ver `docs/GEODATA.md` para a área e estado da extração.

`MapSectorManifest` descreve setores num referencial EPSG:31982 e guarda origem global, limites projetados absolutos, bounds geográficos, camadas, fontes, proveniência, elevação e IDs de vizinhos. `sectorWorldOffset` transforma origem UTM em deslocamento X/Z (norte negativo), e `sectorsShareEdge` identifica bordas adjacentes sem aceitar sobreposição. O manifesto lista Praia Central e Faixa Urbana Expandida com a mesma origem global preservada. São alternativas selecionáveis e sobrepostas, não células vizinhas de uma grade. O runtime carrega apenas um `MapSector` de cada vez; não há streaming. Antes de montar setores adjacentes ainda é necessário alinhar grades de elevação, testar vértices compartilhados e consolidar feições duplicadas.

`GeoWorld` recebe o ID da opção selecionada. O particionador em `SpatialRendering` distribui feições em células de 800 m, no mesmo referencial local leste/norte. Cada edifício inteiro pertence à célula do centroide de seu footprint; vias são fragmentadas nos limites das células com interpolação dos pontos de corte, preservando a continuidade das linhas. Áreas, POIs e árvores também ficam associados a uma célula. Isso mantém bounds locais para culling e LOD sem modificar geometrias-fonte nem a origem do mapa. Vias e edificações são agrupadas por material dentro da célula; footprints Microsoft mantêm uso desconhecido e altura apenas visual estimada. A origem local do setor expandido reutiliza exatamente a origem publicada de Praia Central, mantendo as posições antigas no mesmo ponto do mundo.

Cada célula muda entre LOD próximo, intermediário, distante e oculto conforme sua distância ao jogador; uma margem de histerese de 24–80 m reduz oscilações nos limites. O LOD próximo mantém fachadas, telhados e detalhes existentes; o intermediário usa volumes e materiais simples; o distante representa footprints como volumes baixos de bounding box, sem detalhes decorativos. A representação distante deriva dos dados da construção e não altera o JSON. Vias recebem espaçamento de tesselação de 2 m, 8 m e 24 m conforme o LOD. Árvores são instanciadas por célula; a amostragem de vegetação consulta um índice espacial de obstáculos de 100 m em vez de testar cada ponto contra todos os objetos urbanos. A câmera em terceira pessoa limita o raycast de obstrução às malhas próximas marcadas como oclusoras.

`FrustumCulling.ts` testa o bounding box horizontal de cada célula contra os seis planos do frustum extraído da `projectionMatrix × matrixWorldInverse` da câmera R3F ativa. Os bounds começam pela célula da grade e são expandidos para cobrir os footprints, linhas de via, áreas, POIs e árvores atribuídos, além de 48 m de margem no teste. Se qualquer plano separar completamente a caixa do frustum, a subárvore visual da célula fica invisível; interseções parciais mantêm a célula e deixam os meshes sujeitos ao frustum culling nativo do Three.js. Bounds de geometrias de edifícios e vias agrupados são calculados explicitamente. A orientação vem da câmera real, por isso a verificação também acompanha pitch/yaw e a órbita em terceira pessoa. A classificação é reavaliada quando a câmera se move/roda além de limiares pequenos ou, no máximo, a cada 100 ms; estado React só muda quando a visibilidade/LOD/colisão de uma célula muda.

A distância visual é medida desde a câmera. A ativação dos colliders continua medida desde o jogador e não consulta o frustum, então olhar para trás não remove colisões. O grupo visual pode ficar oculto mantendo os componentes de física montados. No F3, `Frustum por células` é um interruptor de diagnóstico temporário, iniciado ligado e não persistido; desligá-lo mostra todas as células dentro da distância, mas preserva o frustum culling nativo por mesh. Ele permite comparação A/B do custo adicional/benefício do culling celular, não do frustum nativo do renderer.

O contrato `MapTerrain` carrega uma grade local regular Copernicus GLO-30. A malha visível é dividida em blocos de até 32×32 células DEM (aproximadamente 960 m) e usa stride de elevação 1, 2 ou 4 nas faixas de terreno próxima, intermediária e distante. O collider permanece um trimesh invisível com a grade DEM completa, então o LOD visual não altera a superfície física. As vias são subdivididas até 2 m na faixa próxima, sua faixa é recortada contra cada faceta triangular DEM e elevada 0,10 m em relação ao terreno. Assim a superfície coincide com o interpolador do collider; não há collider adicional de via. As outras camadas continuam usando amostras de elevação bilineares. Edifícios usam amostras vizinhas para estimar a base, pois o DSM pode registrar telhados e copas. Praia Central tem 32 footprints OSM e 2.500 Microsoft; a Faixa Urbana Expandida tem 344 OSM e 14.683 Microsoft licenciados. Os footprints Microsoft não têm IDs/classes/alturas medidas. Não há polígono oceânico validado no setor atual.

Colliders trimesh agrupados de edifícios só são montados nas células dentro de 950 m do jogador (limitados também pela distância de visibilidade). A geometria invisível continua válida para colisão; células distantes têm representação gráfica e deixam de participar da física. O terreno mantém o collider completo. O carregamento ainda prepara o setor selecionado integralmente e não faz streaming incremental/unload de células.

A query de edifícios não filtra por nome e usa `building=True`; o OSMnx inclui nodes, ways e relações multipolygon/boundary. Os dados atuais são todos ways. `metadata.buildingAudit` registra contagem por tipo de elemento, partes exportadas e casos fora do setor/sem polígono/reparados. O IDs `way/...` ou `relation/...` identificam a origem; o JSON guarda `source: OpenStreetMap`. Um serviço cartográfico estadual em EPSG:31982 foi auditado como candidato, mas expõe linha CAD de 2021 sem licença de reutilização explícita e não foi incorporado.

O contrato mantém limites locais e identificadores OSM globais para facilitar setores futuros. Setores adjacentes exigirão validar alinhamento das grades, costuras de terreno e deduplicação de feições nas bordas antes de unir os dados. Streaming permanece fora de escopo.

`worldCoordinateToMap`, `worldCoordinateToSvg`, `mapCoordinateToWorld`, `mapCoordinateToSvg` e `sectorLocalBounds` centralizam a conversão entre X/Z Three.js, SVG e leste/norte local. O minimapa e o mapa ampliado usam o mesmo `MapSector` em SVG 2D; a posição mutável do jogador no runtime é publicada à interface a cada 100 ms, sem recriar a cena R3F. O minimapa acompanha o jogador e alterna entre norte fixo e jogador para cima. O mapa completo pausa Rapier enquanto aberto e oferece camadas, zoom, pan e centralização.

O renderer geográfico diferencia vias principais, locais, trilhas e tags de superfície, usa simbologia de areia para polígonos OSM `beach` e água com menor rugosidade. Árvores low-poly instanciadas são amostradas deterministicamente somente em polígonos de parque, bosque, floresta ou grama; algumas recebem copas arredondadas ou arbustivas. Pontos próximos a vias, edificações e água são descartados. O pipeline consulta linhas `natural=coastline` como linhas dirigidas (terra à esquerda, água à direita) e só converte em polígonos de água as faces que podem ser fechadas e validadas dentro do limite projetado. A extração atual não contém costa conectada suficiente para fechar o setor; nenhum oceano é inventado. O DEM Copernicus GLO-30 fornece terreno DSM a aproximadamente 30 m; a faixa viária recortada nas facetas elimina interseções entre os dois meshes sem inventar detalhe altimétrico. As calçadas continuam não derivadas onde o extrato não fornece geometria compatível.

O painel F3 lê coordenadas do runtime. O voo F troca o mesmo rigid body de dynamic para `KinematicPositionBased`, com gravidade zero; ao sair, volta a dynamic e restaura o spawn para evitar reentrada dentro de uma construção ou sob o terreno. A velocidade de depuração é um multiplicador separado da movimentação normal; Shift dobra esse valor enquanto voa.

`WorldRegion` descreve Matinhos, Guaratuba, Pontal do Paraná, Paranaguá e Ilha do Mel como regiões e conexões tipadas. A ilha é independente e alcançada por conexão marítima. Ainda não há streaming; o grafo não exige todas as regiões simultaneamente.

## Modos futuros e multiplayer

A sessão atual não persiste progressão. Sandbox e História deverão compartilhar runtime e sistemas fundamentais, cada qual com contexto próprio de progresso. Contratos de setor e runtime sem dependência da interface deixam pontos de extensão para execução autoritativa futura. Não há backend nem infraestrutura multiplayer nesta fase.

## Performance e limitações

Os presets ficam em `SpatialRendering.ts` e limitam a visibilidade padrão a 1.400 m (Baixa), 2.800 m (Média), 4.600 m (Alta) e 6.500 m (Ultra). Um slider independente permite 700–6.500 m e é persistido nas configurações. A distância de visão da câmera é definida a 250 m além do limite de objetos para evitar corte de horizonte; o culling de feições e a distância de colisão permanecem controles distintos. As distâncias padrão LOD próximo/intermediário são 160/620 m, 260/1.000 m, 360/1.500 m e 460/1.900 m nesses presets, respectivamente. A histerese aplica uma margem de 24–80 m. A distância máxima de colliders de edifícios é 950 m.

O Canvas limita DPR conforme a qualidade. Baixa desliga sombras; Média, Alta e Ultra usam shadow maps de 1.024, 2.048 e 2.048 pixels, com volumes crescentes e atualização periódica de sombras estáticas. A página inicial carrega o motor 3D sob demanda. Vias e edifícios são agrupados por célula e material; vegetação repetida usa instancing. O JSON da Faixa Urbana Expandida tem aproximadamente 5,9 MiB e o pacote assíncrono do mundo fica em torno de 3,2 MB antes de gzip (cerca de 1,09 MB gzip no build anterior validado).

O painel F3 atualiza em intervalos de 0,5 s com FPS médio/mínimo observado, frametime médio/P95/máximo, draw calls/triângulos/pontos por frame e totais da janela, contagem de geometrias/texturas, células dentro/parcialmente/fora do frustum, células ocultas por distância e por frustum, edifícios candidatos a desenho e descartados por causa, CPU medida na classificação do frustum e no ciclo de LOD/distância, células com collider e limites de distância. A contagem de “edifícios elegíveis” é o total de footprints nas células visíveis e dentro da distância; não é a contagem final de edifícios efetivamente rasterizados. Para consulta, o total de células descartadas é dividido pelo total e mostrado como percentual. O renderer nativo também pode descartar meshes individuais.

`renderer.info.memory` fornece contagens de geometrias e texturas, não bytes; memória real, instâncias por camada e VRAM não são reportadas. O tempo apresentado para frustum/LOD mede apenas esses loops no lado CPU; não é tempo total de render CPU. A 03.4.3 adiciona tempo de submissão de `gl.render` no lado CPU e uma consulta `EXT_disjoint_timer_query_webgl2` assíncrona para a GPU quando suportada. A consulta não bloqueia, há no máximo uma pendente, e resultados marcados como disjuntos são descartados. A ausência da extensão aparece no F3. O frametime medido pelo delta do R3F inclui espera e não é apresentado como CPU nem GPU. Quando F3 está fechado, o wrapper de renderização e a coleta temporária são removidos e `renderer.info.autoReset` volta ao comportamento normal.

Na auditoria 03.4.2, o F3 passou a separar o tempo de resposta até os cabeçalhos, leitura do corpo e parse JSON, além do tamanho em bytes do JSON decodificado, tempo síncrono de árvore de vegetação + particionamento e tempo acumulado dos construtores de geometrias de edifícios e vias com quantidade de construções. Esses números são observados no cliente atual; latência de rede, cache e hardware mudam entre execuções. O benchmark reproduzível `npm run benchmark:spatial` compara o custo de particionamento puro, sem renderizar, em cinco amostras após uma de aquecimento por mapa e tamanho de célula. Resultado desta máquina:

| Mapa | Célula | Células | Fragmentos de vias | Média de edifícios/célula | Máximo | Particionamento médio ± desvio padrão |
|---|---:|---:|---:|---:|---:|---:|
| Praia Central | 400 m | 23 | 740 | 110,09 | 258 | 7,69 ± 1,32 ms |
| Praia Central | 800 m | 8 | 667 | 316,50 | 791 | 4,55 ± 1,93 ms |
| Praia Central | 1.200 m | 5 | 638 | 506,40 | 1.513 | 5,21 ± 1,03 ms |
| Faixa Urbana Expandida | 400 m | 194 | 3.711 | 77,46 | 376 | 27,85 ± 2,31 ms |
| Faixa Urbana Expandida | 800 m | 68 | 3.332 | 220,99 | 1.086 | 15,07 ± 1,67 ms |
| Faixa Urbana Expandida | 1.200 m | 39 | 3.173 | 385,31 | 1.992 | 10,96 ± 2,78 ms |

Todos os tamanhos preservaram os 2.532 e 15.027 edifícios dos respectivos JSONs. O benchmark inclui fragmentação de vias e associação das camadas, mas não estima draw calls, triângulos, visibilidade efetiva ou custo Rapier para cada configuração. Não há evidência deste benchmark isolado para trocar o padrão de 800 m; 400 m aumenta células/fragmentos, enquanto 1.200 m concentra mais edifícios em cada célula.

A auditoria encontrou uma geração duplicada de geometrias de edifícios no LOD médio: o mesmo conjunto de caixas agrupadas era construído de novo para o collider e para o visual. O LOD médio agora reutiliza as mesmas geometrias para ambos. No LOD distante, o visual continua simplificado e o collider conserva a representação intermediária existente; no LOD próximo, o visual detalhado continua compartilhado com a colisão. A geometria visual não passou a controlar a ativação física.

Na troca de setor, os tiles de terreno e grupos de edifícios já liberavam suas geometrias explicitamente. A auditoria acrescentou `dispose()` no ciclo de vida das geometrias de áreas (montadas via `primitive`) e vias geradas por célula. Materiais seguem declarativos e são liberados no unmount pelo ciclo R3F; não há cache global de recursos de mapa. Não medimos heap ou VRAM antes/depois, então essa verificação é do ciclo de vida no código, não uma medição de memória retida.

As temporizações de edifícios/vias contam apenas execuções síncronas dos construtores nas células montadas; não incluem upload GPU e não medem geometrias de terreno/áreas, buffers liberados, Rapier ou tempo de montagem React. Ainda não há tempo de construção Rapier, quantidade de instâncias por camada, número de colliders via API do mundo, memória em bytes de GPU/CPU ou comparação de FPS por dimensão de célula e preset. `renderer.info.memory` segue sendo contagem de recursos, não bytes. O custo de `TerrainCollider` mantém a grade DEM completa por requisito; o benchmark desta fase não altera nem reduz a resolução física. As sombras/presets seguem com a configuração anterior (Baixa sem shadow map; Média 1.024; Alta/Ultra 2.048), sem comparação A/B de hardware nesta auditoria.

Não havia benchmark da versão anterior de 03.4 coletado sob condições controladas. Na Fase 03.4.1 foi possível comparar, no mesmo navegador automatizado a 1280×720, preset Médio, spawn e orientação, o culling celular ligado/desligado. Valores F3 são pequenas amostras de janelas consecutivas de 0,5 s, que variam muito neste ambiente:

| Mapa e culling celular | FPS médio | Frametime médio / P95 | Draw calls por frame | Triângulos por frame | Células realmente fora do frustum | Células descartadas pelo frustum | Edifícios descartados pelo frustum |
|---|---:|---:|---:|---:|---:|---:|---:|
| Praia Central ligado | 37 | 27,3 / 91,0 ms | 90,0 | 172.245 | 3/8 (38%) | 3 | 806 |
| Praia Central desligado | 32 | 31,1 / 97,8 ms | 93,5 | 175.024 | 3/8 (38%) | 0 | 0 |
| Faixa Expandida ligado | 7 | 139,6 / 241,4 ms | 196,5 | 260.491 | 39/68 (57%) | 39 | 4.735 |
| Faixa Expandida desligado | 7 | 141,0 / 198,0 ms | 198,3 | 263.757 | 39/68 (57%) | 0 | 0 |

O culling celular retirou do conjunto visível 806/2.532 footprints em Praia Central e 4.735/15.027 na Faixa Expandida no enquadramento testado. A coluna “realmente fora do frustum” continua descrevendo a câmera também com o toggle desligado; as colunas seguintes mostram o que o culling celular efetivamente descartou. Draw calls/triângulos ficaram praticamente iguais (o frustum culling nativo por mesh continuou ativo); FPS e frametime variaram entre as janelas sem tendência consistente. Assim, os contadores comprovam que células fora do enquadramento deixam de participar da subárvore visível, mas estes dados **não demonstram uma melhora de desempenho mensurável** no navegador automatizado. A atualização do frustum/LOD apareceu entre 0,00 e 0,10 ms, com arredondamento de duas casas, o que não é perfil de CPU de alta precisão. Não se afirma ganho de FPS ou GPU.

Na 03.4.2 foi feita uma execução adicional do servidor Vite local no navegador integrado, resolução confirmada 1280×720, preset Médio, terceira pessoa, frustum ligado e F3 aberto. Após aquecimento, as janelas de 0,5 s no enquadramento inicial mostraram:

| Mapa | FPS médio observado nas janelas | Frametime médio / P95 / máximo observado | Draw calls/frame | Triângulos/frame | Células fora / descartadas | Edifícios visíveis candidatos |
|---|---:|---:|---:|---:|---:|---:|
| Praia Central | 31–52 | 19,1–31,9 / 44,6–164,8 / 49,3–164,8 ms | 92,0–93,4 | 173.436–174.330 | 3 / 3 | 1.726 |
| Faixa Urbana Expandida | 4–7 | 148,8–270,7 / 260,2–370,1 / 260,2–370,1 ms | 183,0–210,0 | 253.325–267.657 | 39 / 39 | 8.764 |

Na Praia, a resposta/corpo/parse mediu 11,8/240,1/2,5 ms, JSON 0,94 MiB e vegetação + partição 16,8 ms. Na Faixa Expandida mediu 19,3/34,1/40,0 ms, JSON 5,84 MiB e vegetação + partição 77,8 ms. As geometrias acumuladas em 18 construções foram 149,2 ms de edifícios e 391,4 ms de vias na Praia; em 40 construções foram 259,8 ms e 344,6 ms na Faixa Expandida. As amostras por mapa foram poucas, janelas curtas e com F3 aberto; os percentis e extremos variaram muito, não foi possível repetir os três enquadramentos nem recolher a condição F3 fechado neste ambiente. Estes dados confirmam que a Faixa Expandida ainda tem uma diferença grande de custo no cliente testado, mas não isolam o gargalo entre construção, CPU de render e GPU.

O Occlusion Culling de edifícios não foi implementado. O Three.js/WebGL não oferece uma consulta portátil com resultado imediato confiável; consultas de oclusão são assíncronas, suscetíveis a resultados disjuntos e exigiriam estado temporal para evitar que prédios visíveis pisquem. Raycasts para cada célula/oclusor em cada frame poderiam custar mais que a geometria poupada. O raycast já existente em `FollowCamera` só impede que a câmera atravesse edifícios e não é usado para esconder edifícios do renderer. Para a fase atual, a redução de travessia da cena por subárvores invisíveis é previsível e conservadora; occlusion queries precisam de profiling em hardware-alvo antes de serem adicionadas.

### Fase 03.4.3 — isolamento e diagnóstico

O F3 tem toggles visuais independentes para edifícios, vias, vegetação, terreno, água, áreas verdes, POIs e sombras, além de **Todas as camadas visuais desligadas**. Os controles mudam `visible`/flags de sombra sem desmontar a camada nem descartar geometrias; o estado dos colliders não acompanha os toggles visuais. A demonstração costeira não tem essas camadas geográficas separadas, então seus toggles de camada operam sobre o grupo visual de demonstração. Física de edifícios, collider DEM e simulação Rapier têm controles de diagnóstico separados. São temporários: os valores padrão são restaurados ao fechar F3, sair da partida ou trocar de setor. Desativar o DEM pode deixar o personagem sem chão, por isso o painel avisa do retorno automático ao spawn seguro.

As medições exibidas incluem FPS, frametime médio/P95/máximo, draw calls e triângulos por frame, geometrias/texturas, corpos e colliders Rapier ativos/totais, submissão de comandos do renderer pela CPU, consulta de GPU quando disponível, médias dos callbacks `useFrame` do jogador/câmera, Long Tasks se o navegador expuser essa API, além dos contadores já descritos de visibilidade/LOD, carregamento e construção geométrica. A contagem de atualizações React de visibilidade é acumulada. Os números de memória continuam sendo contagens, não bytes.

Limites de interpretação: não se mede o custo total JavaScript da thread principal por frame, o tempo interno dos componentes React, entrada, atualização Rapier, GC, memória real, quantidade de objetos por camada ou tempo de upload para a GPU. O “CPU render-submit” cronometra somente a chamada síncrona `gl.render`; `useFrame` de Player/câmera é cronometrado separadamente. A API Long Tasks detecta tarefas acima do limiar definido pelo navegador, não atribui call stacks. `delta`/frametime não é CPU time. O conjunto de dados anterior não faz marcação de entrada nem perfil direto de paint/layout. Use o Chrome DevTools Performance para call stacks, GC e atribuição de tarefas; o F3 não substitui esse perfil.

Na auditoria do fluxo R3F, `GeoWorld` gera posições determinísticas das árvores e particiona o setor em `useMemo([sector])`; esse trabalho ocorre na montagem/troca de setor, não por frame ou movimento de câmera. Matrizes de fachadas, geometrias de vias, áreas, edifícios e tiles de terreno também usam `useMemo` conforme seus dados/LOD. `GeoWorld` classifica células pelo frustum e distância no callback `useFrame`, no máximo a cada 100 ms ou após movimento relevante da câmera; o array percorre as 68 células na Faixa Expandida, não milhares de feições. O estado React só é atualizado quando LOD, visibilidade ou collidability de célula muda. Cada tile de terreno verifica LOD a cada 350 ms e muda stride só se a faixa desejada mudou. A sombra direcional estática pede atualização a cada 750 ms quando habilitada. Player e câmera têm callbacks por frame; os demais `useFrame` encontrados incluem animação do personagem, água demonstrativa e coleta de diagnóstico. A física Rapier mantém seus colliders conforme proximidade/configuração. Isso identifica frequência/local de trabalho, mas ainda não prova o custo relativo de cada subsistema.

#### Captura controlada no F3

O botão **Iniciar benchmark · 5 s + 10 s × 3** aplica cinco segundos de aquecimento e coleta janelas do painel a cada 0,5 s durante dez segundos em cada uma de três repetições (alvo de 20 janelas por repetição). Uma captura só é apresentada como comparável quando cada repetição tem pelo menos 15 janelas; abaixo disso, o painel oculta os números e marca a captura como insuficiente. Mantenha a aba do jogo em primeiro plano, pois a política de execução em segundo plano do navegador pode reduzir a frequência dos callbacks. Para comparar, carregue um mapa, pare jogador e câmera no spawn, mantenha 1280×720, preset Médio, terceira pessoa, mesmo enquadramento, frustum ligado e mapa SVG fechado; altere somente a configuração testada e repita a captura. O benchmark não avança automaticamente pela sequência A–K, não fixa spawn/orientação e não exporta um arquivo de resultados. Registre manualmente o mapa, configuração e resumo visível antes de iniciar a próxima captura. Para C–G, restaure todas as outras camadas. Para DPR, preserve a janela física. Não desative física do jogador durante a captura; teste collider de edifícios em área segura e confirme recuperação antes de prosseguir.

#### Observações A/B nesta execução

No preview de produção local a 1280×720, preset Médio, terceira pessoa, F3 aberto, foram anotadas janelas individuais de 0,5 s para conferir que os controles funcionam. Elas não são as três repetições de 10 s do procedimento acima e não permitem concluir que uma camada causa o baixo FPS:

| Mapa/configuração observada | FPS | Frametime médio / P95 / máximo | Draw calls/frame | Triângulos/frame | CPU render-submit | GPU timer | Geometrias / colliders ativos |
|---|---:|---:|---:|---:|---:|---:|---:|
| Praia Central, normal | 58 | 17,2 / 27,5 / 31,4 ms | 91,8 | 173.357 | 1,77 ms | 2,02 ms | 92 / 31 |
| Praia Central, edifícios visuais desligados | 60 | 16,7 / 26,6 / 26,7 ms | 85,3 | 164.727 | 1,51 ms | 2,06 ms | 92 / 31 |
| Faixa Expandida, normal | 46 (mín. 9) | 21,9 / 48,6 / 114,8 ms | 169,7 | 236.069 | 2,40 ms | 2,69 ms | 192 / 42 |
| Faixa Expandida, todas as camadas visuais desligadas | 41 | 24,6 / 54,9 / 118,5 ms | 98,5 | 117.532 | 2,81 ms | 1,96 ms | 192 / 42 |

Os colliders e a contagem de geometrias permaneceram nos mesmos valores ao esconder a representação visual. Desligar todos os visuais também desliga sombras, portanto essa linha não isola uma única camada. Uma captura anterior reduziu colliders ativos de 42 para 2 ao desligar colliders de edifícios; em outro teste, desligar também o DEM fez o personagem cair e o retorno ao spawn o recuperou. No conjunto atual, o controle de colliders provocou uma tela azul/verde vazia na aba automatizada, então o teste de física não foi medido novamente. Os snapshots de 0,5 s acima não são benchmark comparativo. A matriz controlada abaixo cobre A/B nos dois mapas e C–I/variações de DPR e shadow map somente na Faixa Expandida; J/K não foram concluídos.

Uma tentativa inicial no navegador integrado, com a aba oculta, coletou apenas 3 janelas por repetição em vez das 20 esperadas; o painel agora rejeita esse resumo. Com o preview em primeiro plano foi possível obter 20/20 janelas em cada uma das três repetições nas condições registradas abaixo. A imagem retornada pelo navegador tinha 1060×1049 pixels; a sessão não confirmou explicitamente o viewport CSS nem usou o alvo 1280×720. As capturas permitem comparar as condições entre si nesta sessão, mas não afirmam resultados a 1280×720 nem representam o hardware do usuário.

#### Capturas A/B e camadas — Faixa Expandida

Capturas feitas no mesmo preview e no mesmo enquadramento, preset Médio, terceira pessoa, frustum ligado, jogador parado no spawn, mapa SVG fechado, DPR padrão efetivo 1,00, exceto onde indicado. Cada linha tem 3 repetições de 10 s e 20 janelas de 0,5 s por repetição. FPS mostra média e intervalo entre médias das repetições; CPU é `gl.render` síncrono, e GPU vem do timer query. A linha “visuais desligados” inclui sombras desligadas. Os colliders ficaram ativos nas comparações visuais. A contagem de geometrias não caiu quando a camada visual foi escondida (Praia: 92; Faixa: 198), confirmando que o toggle altera participação visual sem desmontar as malhas.

| Configuração | FPS médio (faixa) | Frametime médio / P95 | CPU submit | GPU | Draw calls | Triângulos | Colliders ativos |
|---|---:|---:|---:|---:|---:|---:|---:|
| Praia Central — normal | 59,4 (59,2–59,5) | 16,8 / 20,4 ms | 1,69 ms | 2,39 ms | 91,2 | 172.962 | 30 |
| Praia Central — todos os visuais desligados | 59,6 (59,5–59,8) | 16,8 / 20,6 ms | 0,67 ms | 0,06 ms | 29,0 | 1.200 | 30 |
| Expandida — normal, shadow map 1.024 | 50,9 (50,5–51,3) | 19,9 / 51,5 ms | 3,39 ms | 3,82 ms | 184,4 | 254.060 | 37 |
| Expandida — todos os visuais desligados | 58,6 (57,7–59,1) | 17,1 / 34,9 ms | 0,91 ms | 0,09 ms | 29,0 | 1.200 | 37 |
| Expandida — edifícios desligados | 55,1 (53,6–56,3) | 18,3 / 48,1 ms | 2,52 ms | 2,71 ms | 138,8 | 145.829 | 37 |
| Expandida — vias desligadas | 56,7 (55,1–57,9) | 17,9 / 41,1 ms | 2,52 ms | 1,77 ms | 137,3 | 124.220 | 37 |
| Expandida — vegetação desligada | 54,6 (53,4–55,6) | 18,6 / 45,8 ms | 2,64 ms | 3,39 ms | 143,2 | 244.867 | 37 |
| Expandida — terreno visual desligado | 56,0 (55,0–56,6) | 18,0 / 44,2 ms | 2,60 ms | 2,49 ms | 155,2 | 244.072 | 37 |
| Expandida — água + áreas verdes desligadas | 56,6 (54,8–57,7) | 17,8 / 40,7 ms | 2,59 ms | 3,10 ms | 142,2 | 248.905 | 37 |
| Expandida — sombras desligadas | 57,0 (56,3–57,6) | 17,6 / 40,7 ms | 2,46 ms | 2,03 ms | 168,0 | 250.586 | 37 |
| Expandida — DPR 1,25 | 52,8 (51,5–54,5) | 19,1 / 48,6 ms | 3,03 ms | 4,18 ms | 169,4 | 251.304 | 37 |
| Expandida — DPR 1,5 | 48,6 (46,8–50,5) | 21,0 / 55,6 ms | 3,38 ms | 5,49 ms | 169,5 | 251.378 | 37 |
| Expandida — shadow map 2.048 | 54,2 (52,1–56,7) | 18,7 / 43,9 ms | 3,06 ms | 3,36 ms | 169,3 | 251.286 | 37 |

O contraste A/B mostra que a representação visual é uma parcela grande do custo neste preview: desligar tudo cortou draw calls de 184,4 para 29 e triângulos de 254 mil para 1.200, e a média de FPS subiu de 50,9 para 58,6. Nos testes unitários, edifícios, vias, terreno e sombras tiveram reduções visíveis em pelo menos parte dos contadores; vegetação isolada e água/áreas verdes tiveram efeito menor. Não some os deltas individuais: camadas compartilham materiais, sombras, bounds e chamadas de renderer; as condições têm variação, e o FPS se aproxima do teto do preview. DPR 1,5 elevou GPU de 3,82 para 5,49 ms e reduziu FPS médio; DPR 1,25 teve resultado próximo ao baseline. O shadow map 2.048 não mostrou piora consistente em relação ao preset 1.024 nessa amostra. Isso identifica renderização visual como gargalo do preview, mas não define uma otimização universal nem explica a medição de 4–7 FPS do relatório anterior ou o desempenho no computador do usuário.

No preview de produção, Praia Central e Faixa Urbana Expandida renderizaram cenário, personagem, mapa e minimapa. Durante a bateria automatizada, a aba ficou uma vez numa tela azul/verde sem interface após uma tentativa de controle físico; recarregar restaurou o jogo, e um novo carregamento da Faixa Expandida voltou a renderizar normalmente. Não foi capturado erro de renderer que permita atribuir causa. Portanto a falha azul/verde foi transitória nesta sessão, mas a tela azul persistente relatada no computador do usuário não foi reproduzida ou diagnosticada.

#### Conclusão desta etapa e próximo diagnóstico

Os dados isolam o custo agregado da representação visual na Faixa Expandida deste preview, com efeito repetível em edifícios, vias e sombras; não localizam ainda os objetos ou materiais que explicam a diferença de frame time. A geração de árvores e o particionamento ocorrem na montagem, não em cada frame. Depois das capturas, o F3 passou a temporizar as duas operações separadamente. Uma leitura inicial após a mudança registrou JSON de 5,84 MiB, geração de posições de árvores em 54,8 ms e particionamento em 28,1 ms; é uma única observação de carregamento, não uma média nem custo por frame. A matriz física J/K, a resolução 1280×720 e o perfil no computador-alvo continuam pendentes. Próximo passo: repetir as condições em navegador/hardware do usuário com DevTools Performance aberto, confirmar a resolução, diagnosticar a tela azul, medir Rapier com segurança e, então, otimizar batching/materiais/sombras nas camadas que mostrarem diferença repetível. Não iniciar streaming nem refatoração ampla com base somente nestes snapshots.

Não há streaming, descarte/descarregamento de recursos por célula nem validação de FPS sustentado em hardware de produção ou dispositivo móvel real. A Faixa Urbana Expandida é carregada como um setor inteiro; vale perfilar custo de geração inicial, RAM real e desempenho em aparelhos modestos antes de afirmar uma melhora mensurável ou iniciar streaming contíguo.

As colisões cobrem piso e edificações demonstrativas. Controles foram conferidos no layout desktop e num viewport móvel; multitouch real ainda precisa ser validado num dispositivo físico.

## Fase 03.5 — Vida Caiçara: HLOD

Esta seção atualiza as descrições históricas acima. A identidade pública mudou para Vida Caiçara; `caicara-settings` continua sendo a chave de armazenamento, sem renomear diretórios, IDs geográficos ou assets.

### Hierarquia e relevância

`Hlod.ts` prepara uma vez por setor folhas de 100 m agrupadas por pais de 800 m. Bounds 3D incluem dimensões completas e altura das construções. Os pais são rejeitados antes das folhas; só as folhas candidatas passam pela seleção individual. A grade anterior continua atendendo vias, áreas, vegetação e física. A hierarquia não é ainda quadtree nem streaming de arquivos.

A classificação determinística usa área líquida do footprint, dimensões horizontais, volume com altura confiável, tipo, confiança da fonte e importância explícita. Limiares estão em `HLOD_RULES`: áreas de 400/1.800/6.000 m² e alturas confiáveis de 15/30/60 m para relevante/alta/landmark; volume confiável de 6.000/30.000 m³ e extensão >=60 m com área >=200 m² também podem elevar relevância. Igrejas, catedrais, torres e monumentos conhecidos recebem alta relevância. Confiança <0,8 limita a classificação automática a relevante. Overrides explícitos prevalecem.

`osm:height` é medida declarada, `osm:building:levels` é altura derivada de pavimentos e `visual-default` é fallback. Campos de altura desconhecidos são tratados conservadoramente como fallback. Estimativas não elevam a classe por altura/volume; área continua válida. O arquivo separado `src/world/overrides.ts` aceita IDs estáveis por setor, relevância, importância geográfica/paisagística e distâncias personalizadas. URLs de modelos GLB normal/simplificado são apenas contratos futuros; não há carregador/editor de overrides nem inferência de landmarks ausentes nos dados.

### Representações e câmera

Média usa 250/800/2.000/5.000 m; multiplicadores Baixa 0,7, Alta 1,2 e Ultra 1,4. O último alcance e toda seleção respeitam a visibilidade configurada (700–6.500 m). LOD0 preserva extrusão, telhados e fachadas existentes. LOD1 usa caixas instanciadas nas dimensões/alturas originais. LOD2 exige relevância >=1; LOD3 >=2; LOD4 só ocupação agregada. Os LODs 2/3 têm a mesma geometria mínima de caixa, mas conjuntos semanticamente distintos. Nenhuma altura distante é truncada a 12 m no HLOD.

Distância é euclidiana 3D até o centro da construção, incluindo sua elevação. A aproximação de tamanho aparente usa `max(largura, profundidade, altura) × alturaRender / (2 × tan(FOV/2) × distância)`. O limiar base é 12 pixels no preset Médio; escala inversamente com qualidade e densidade distante. Landmarks são preservados do descarte por pixels dentro do alcance. Isso é uma aproximação conservadora do tamanho, não projeção de vértices, oclusão nem área exata em pixels. Ao subir diretamente sobre casas, a distância 3D reduz detalhe e relevância individual.

Reavaliação a cada 200 ms, histerese de distância ±12% e de pixels −20%/+20%. Sem transparência em massa. Frustum hierárquico é recalculado da câmera real; Three.js conserva seu descarte nativo. Em rotação muito rápida pode haver latência visual até 200 ms. O modo de voo permite pitch até ±(π/2−0,01); a câmera ao caminhar conserva seus limites anteriores. Botões F3 permitem inspeção a 100/500/1.000/3.000 m acima do DEM local, vista vertical e horizonte.

Uma caixa de ocupação de 0,5 m por folha sintetiza apenas os edifícios descartados por relevância/pixels. Área e centro vêm dessas construções; não é uma quadra geográfica validada. É um fallback barato para 03.6, sem texturas proprietárias nem modificação dos JSONs. Pode cobrir vias ou apresentar descontinuidade em declives: não é a solução territorial definitiva.

### Recursos, colisão e diagnóstico

`HlodResourceCache` mantém até 96 lotes de detalhes, cancela pedidos obsoletos, reutiliza lotes e libera recursos ao expulsar entradas ou sair do setor. A fila inicia no máximo duas construções por frame e para ao atingir 4 ms entre construções; uma construção síncrona individual pode ultrapassar esse orçamento. Enquanto aguarda, a construção recebe um único volume simples, contado em LOD1. Volumes/proxies compartilham caixas e materiais por batch; atualizações alteram matrizes e cores, sem gerar uma nova geometria por edifício. Capacidades de instancing crescem/encolhem em potências de dois. Dados preparados e histórico de seleção ainda permanecem em RAM para o setor completo.

Colisões ficam em `CellCollision`, fora de `SpatialCell` e de seus grupos de visibilidade. Cada célula próxima mantém geometria detalhada fixa, independentemente de LOD/frustum/toggles visuais. Entrada em 950 m do jogador e saída em 1.030 m; distância de visão não diminui esse raio. Isso corrige o caso inicial de célula atrás da câmera sem collider. O custo é uma representação física própria, em vez de trocar geometria física com LOD. Terreno mantém collider integral. `useRigidBodyEnabled` conserva verificação `isValid()` e callback de referência; StrictMode permanece habilitado.

F3 separa total, candidatas avaliadas, representadas por LOD, descartes mutuamente exclusivos, landmarks, proxies, grupos, transições, atualização e construção CPU. Geometrias/texturas são contagens do renderer, não memória em bytes. Draw calls não são edifícios. Motivos têm prioridade distância do pai/folha, frustum, distância individual, relevância e pixels; a soma de representadas e descartadas equivale ao total. Uma candidata pode acabar descartada na etapa individual. Números são elegíveis antes do culling nativo, não prova de pixels rasterizados.

Comparação anterior, relevância, pixels, cores LOD e destaque de landmarks são temporários e não persistem. Fechar F3 mantém os controles da sessão e a captura ativa para medir com painel fechado; menu/troca de mapa restauram o HLOD padrão. Presets continuam controlando vegetação: completa perto, um terço no intermediário, omitida como árvores individuais longe; polígonos de áreas permanecem.

Ver [relatório 03.5](PHASE_03_5_REPORT.md) e resultados brutos em `docs/benchmarks/`. A comparação anterior reutiliza o renderer visual legado dentro do runtime corrigido, não é execução do binário histórico inteiro. Não comparar diretamente seus FPS com números históricos em outro viewport/modo/hardware.

O mapa 2D do corredor usa atlas offline em três escalas (`public/maps/atlas/litoral-conectado`), carregado por viewport/zoom no `MapOverlay`, independente da residência dos recursos do `WorldStreaming` 3D. Teleporte continua validado pelo setor jogável e aguarda DEM e colisores.

O atlas retangular 2D usa base contínua de terra/mar e páginas de feições de 8 km carregadas segundo viewport/zoom (`useMapAtlas`); isso não consulta o cache 3D nem instancia física. O cache 2D retém até 64 páginas, cancela pedidos obsoletos e mantém três solicitações simultâneas.

## Protótipo veicular 03.12.3

`src/core/vehicles` encapsula configuração, controle, estado, chassi/Rapier, visual, câmera e gerenciador. O runtime compartilha apenas estado e intenção de comando. O World Streaming recebe posição e alvo físico à frente; o gate veicular exige cobertura, DEM e colisores montados no corredor. O personagem desativa seu corpo durante condução; o mapa usa a posição física do veículo. O passo Rapier fixo de 1/60 s e o StrictMode continuam ativos. [Detalhes e limites](PHASE_03_12_3_REPORT.md).

## Calibração veicular 03.12.3

`VehicleTuning` centraliza os limites das forças de resistência e freios e dos coeficientes de aderência. O controlador Rapier é mantido ao ajustar parâmetros no F3. Pontes requerem extensão do contrato `MapRoad` e do pipeline de exportação antes da geração física; os dados publicados não preservam `bridge`/`layer`.

## Estabilidade 03.12.4 Parte 01.4

`FrameHistory` guarda uma janela móvel de 30 s de tempos reais entre callbacks de frame, pausada/limpa quando a aba perde visibilidade. O F3 mostra os últimos 240 pontos, percentis P50/P95/P99, FPS low e limiares de stalls. Um pico acima de 50 ms pode carregar o evento recente de publicação ou seleção territorial, com célula e duração; a associação temporal é indício, não rastreamento causal completo. A captura de benchmark continua exigindo aba visível e 30 s, mas não descarta intervalos superiores a 1 s por si só. Long Tasks, GPU timer e heap JS dependem das APIs do navegador.

Na implementação inicial desta etapa, `selectStreamResources` calculava projeção limitada da velocidade, levava em conta a direção da câmera e ampliava moderadamente o raio com altitude. A revisão 01.4.5 removeu a direção da câmera da residência: orientação altera visibilidade e LOD, enquanto posição, velocidade, alvo físico e histerese determinam páginas. `WorldStreamCache.prepare` limita admissão por quantidade e tempo, executada na cadência atual de reconciliação (~200 ms). A integração React/Three/Rapier permanece síncrona e pode exceder 4 ms em uma tarefa individual. `PreparationBudget` limita quantas construções começam por frame, mas também não interrompe um job indivisível. O cache DEM mantém regras próprias.

### Segunda rodada 01.4 — preparação viária em Worker

`RoadMeshData` é a implementação comum da preparação geométrica. O pool em `world/workers` executa até dois jobs e transfere posições/normais; o hook cancela resultados obsoletos, preservando a identidade das dependências. A integração Three/GPU e commits React seguem síncronos. Colliders de edifícios são preparados em lotes de 24, um novo trabalho físico por frame. A prontidão da célula exige todos os lotes. Ver limites e experimento 800/400/200 m em `PHASE_03_12_4_PART_04_2_REPORT.md`.

### Tela de carregamento 01.4.3

`WorldSession` consome os estágios de `WorldStartup` e mostra `LoadingScreen`; a interface não decide prontidão territorial. `LoadingImageManager` valida o manifesto local, seleciona com peso e evita repetição consecutiva. A arte carregada é WebP local e o fallback é CSS. Após `ready`, a tela sai por opacidade durante 600 ms; o jogo já está pronto por trás. O estado de erro conserva seu painel e relatório copiável. A política inicial do pool encerrava trabalhos ativos cancelados; a revisão 01.4.4 tornou essa decisão seletiva. O F3 expõe telemetria acumulada.

### Instrumentação 01.4.4

`MovementBenchmark` define cenários temporizados e alimenta o mesmo `GameRuntime` usado pelos controles físicos. `App` coleta timestamps de frames e amostras de telemetria a cada segundo; o JSON inclui métricas de streaming, recursos, geometria e workers. A distância mínima invalida percursos bloqueados. O modo ainda não segue a rede viária automaticamente e requer posicionamento inicial adequado. O pool preserva workers em cancelamentos sem substituto mais prioritário ou com job próximo da conclusão; só preempção urgente pode encerrar um worker. `firstResponseOverheadMs` é limite superior de startup, pois inclui despacho e transferência. Ver [relatório 01.4.4](PHASE_03_12_4_PART_04_4_REPORT.md).

### Revisão 01.4.5

O pool viário guarda por worker o último contexto de terreno (identidade e versão DEM) e até 16 contextos de vizinhança reduzidos; tarefas seguintes referenciam as chaves quando o contexto permanece no worker. Posições/normais de saída continuam transferíveis. O cache territorial publica revisões não físicas no máximo uma vez por segundo; DEM e mudança de páginas de colisão publicam imediatamente. `PreparationBudget` retém 40 reservas geométricas para o veículo. Em cruzeiro de helicóptero acima de 35 m AGL, o raio horizontal de colisores de edifícios é 450 m e retorna a 950 m em descida ou baixa altitude; o alvo à frente mantém preparação antecipada. O F3 exporta estado gráfico para investigar artefatos. O orçamento ainda não unifica parse, publicação, upload e descarte; ver [relatório 01.4.5](PHASE_03_12_4_PART_04_5_REPORT.md).

### Revisão 01.4.6 — edifícios incrementais

`HlodBuildings` mantinha cache estrutural de 24 grupos de 100 m na 01.4.6 e cache independente de matrizes de fachada de 48 grupos. A chave estrutural inclui ID do grupo e atributos geométricos das feições; o detalhe usa a mesma identidade de grupo e seleciona janelas/portas por edifício sem refazer as matrizes quando a lista LOD 0/1 varia. LOD 0 contém paredes/telhados e todos os detalhes, LOD 1 conserva a estrutura e reduz janelas, LOD 2 usa caixas `instanceColor` com `buildingDisplayColor(tipo, ID)`, LOD 3 agrega cor predominante; o raster panorâmico continua separado. A preparação usa o orçamento existente, com demanda estrutural ordenada por proximidade. O F3 alterna original, incremental e somente estrutura; este último deixa de solicitar detalhes e usa acabamento sem textura. Colisores permanecem no ciclo físico independente. O HLOD evita concatenação extensa de IDs na assinatura de seleção. `SpatialBuildings` memoriza partições e árvores por categorias relevantes para não repetir trabalho quando uma publicação territorial altera outra categoria. Ver [relatório 01.4.6](PHASE_03_12_4_PART_04_6_REPORT.md). Na 01.4.6, o piloto Python `VCBS1` ainda não participava do carregamento em produção.

### Revisão 01.4.7 — piloto territorial e cores

O pipeline Python gera cinco páginas VCBS1 compactadas, com sidecar de metadados e hashes SHA-256 da fonte e do binário, e quatro grupos VCBM1 de 100 m com posições, normais, índices e bounds. O worker `BuildingPageWorker` lê, descomprime e valida; o decoder TypeScript reconstrói footprints 1:1 e rejeita dados incompatíveis. `StreamedGeoWorld` usa o piloto apenas nas páginas selecionadas pelo modo F3 e recorre ao JSON após falha validada. `HlodBuildings` só aceita malha offline quando os IDs do grupo correspondem exatamente ao pacote. Os colisores e as páginas externas ao piloto continuam no fluxo existente.

`buildingVisualIdentity` deriva parede, telhado, acento, acabamento e semente a partir de tipo/ID e da paleta compartilhada pelo Python. Os LODs individuais e agregados consultam a mesma identidade; as texturas de acabamento aplicam modulação neutra de luminância. O cache estrutural agora admite até 12 grupos, deixando margem para as vias na carga inicial. `PreparationBudget` separa publicação não essencial da preparação de geometria e detalhe no mesmo frame; física/DEM e primeira publicação mantêm prioridade. A sonda de publicação mede do início do render da revisão ao efeito de layout, enquanto composição, workers e buffers têm contadores próprios. O F3 permite comparar 0,25/0,5/1/2 s; 1 s permanece padrão após o ensaio controlado que piorou com 0,5 s. Os caches HLOD estimam bytes de atributos e matrizes e usam limites suaves por preset, preservando entradas solicitadas. A agenda ainda não cobre completamente rede, parse JSON, upload GPU, GC, descarte e memória em bytes fora do HLOD. Ver [relatório 01.4.7](PHASE_03_12_4_PART_04_7_REPORT.md).

### Revisão 01.4.8 — início da reconciliação seletiva

`IncrementalSpatial` conserva a identidade de `WorldCell` quando as referências de feições não mudam. `SpatialCell` e `CellCollision` agora usam `memo`; `SpatialBuildings` passa a mesma referência de camadas visuais a todas as células durante uma revisão. Assim, uma publicação global ainda percorre a árvore superior, mas não executa o render dos filhos de uma célula inalterada. A extração completa do estado por categoria/célula e o agendamento de integração permanecem em andamento. Ver [relatório 01.4.8](PHASE_03_12_4_PART_04_8_REPORT.md).

A continuação 01.4.8 separa validade do percurso da densidade de amostras de telemetria em `FrameBenchmark.captureValidity`: frames brutos de um voo lento permanecem válidos para diagnóstico mesmo quando há menos de 0,7 amostra por segundo. `createVegetationTreePositions` conserva a ordem determinística, mas usa bins de 3,4 m para verificar a distância entre árvores, eliminando a busca global por candidato. O custo da publicação ainda precisa de perfil de CPU/React e de extração granular do estado territorial.
