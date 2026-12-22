# Fase 03.12.4 — Parte 01.4.8 (em andamento)

## Primeira correção implementada

A publicação territorial entrega um novo objeto `MapSector` a `GameWorld`. Mesmo quando as listas de uma categoria mantêm a referência, `LoadedMap` e `SpatialBuildings` reconciliam a árvore de células. `IncrementalSpatial` já reutiliza o objeto de células cujo conteúdo não mudou, mas `SpatialCell` e `CellCollision` não eram memorizados; cada publicação os renderizava novamente. Além disso, o prop `layers` de `SpatialCell` era criado com spread para cada célula em cada render, impedindo uma comparação rasa estável.

`SpatialCell` e `CellCollision` agora são componentes `memo`, e a variante de camadas visuais é memorizada uma vez por render de `SpatialBuildings`. Isso conserva a identidade dos componentes de células inalteradas, preserva `useFrame` e os colliders montados e evita reconciliação de filhos dessas células. A mudança mantém a chave persistente `cell.id`, o HLOD incremental e as referências de `WorldStreamCache.compose`.

Esta é uma correção localizada, não uma conclusão sobre a causa total dos 20 stalls. O intervalo render→layout inclui trabalho React, Three, Rapier e espera de agendamento. Ainda faltam perfil de CPU/React, contadores de render/mount por célula, publicação incremental por categoria, orçamento global e piloto viário offline antes de afirmar que a meta da fase foi atingida.

## Referência e validação pendente

A referência permanece [voo baixo de 30 segundos da 01.4.7](benchmarks/phase03-12-4-part04-7/flight-final-30s.json): 26,44 FPS, P95 64,8 ms, P99 515,5 ms, 20 stalls acima de 250 ms. A comparação A/B de três repetições antes e depois ainda não foi executada. A Parte 01.4 permanece aberta; 01.5–01.7 e Parte 02 seguem bloqueadas.

## Verificações desta primeira alteração

`npm run build` passou. `npm test -- --run` passou com 217 testes em 44 arquivos. A suíte Python no `.venv-geo` passou com 45 testes. Ainda não há benchmark pós-correção, portanto nenhuma redução numérica de stalls foi reivindicada.

## Benchmark do desenvolvedor e correção do coletor

O arquivo `/home/ti/Downloads/vida-caicara-benchmark-1797778695643.json` registra voo baixo curto balanceado, 1920 × 1047, DPR 1, 30,03 s, 328,72 m, 235 frames, 7,83 FPS, P95 1.301,6 ms, P99 1.357,6 ms e 16 frames >250 ms. A primeira correção com `memo` foi insuficiente. O arquivo contém `runs[0].valid: true`, mas `valid: false` apenas porque foram colhidas 20 amostras por segundo e o limiar era 21. A perda de amostras é consequência dos stalls. `captureValidity` separa validade de captura/percurso de suficiência de telemetria para comparação; o F3 informa a ressalva sem descartar timestamps brutos. A captura do desenvolvedor permanece referência diagnóstica, mas não foi gerada de novo após a correção do coletor.

A associação de todos os 16 stalls ao evento render→layout é uma correlação de proximidade temporal do `FrameHistory`, não uma stack de CPU. O campo `events[].frameMs` vem desse monitor, enquanto `runs[].maxMs` é calculado dos timestamps brutos do benchmark, em janelas/instantes de amostragem distintos; por isso um evento pode indicar duração superior ao máximo bruto da captura. A causa do segundo de bloqueio ainda exige perfil do navegador com stacks e tarefas GPU/GC. Não há alegação de melhora de FPS nesta rodada.

## Processamento síncrono identificado no fluxo territorial

`SpatialBuildings` recalcula posições de árvores quando listas de edifícios, vias, vegetação ou água mudam. `createVegetationTreePositions` já usava índices de 100 m para obstáculos, mas cada candidato aceito percorria a lista completa de árvores colocadas para checar o raio de 3,4 m. Essa etapa cresce quadraticamente com o total de árvores. Foi substituída por bins de 3,4 m e busca nas nove vizinhanças; a ordem e a regra geométrica foram preservadas. É uma redução de trabalho algorítmico na thread principal, mas o perfil do navegador ainda precisa determinar sua parcela nos stalls de ~1 s.

## Verificações da continuação

`npm test -- --run`: 218 testes em 45 arquivos aprovados após as correções. `.venv-geo/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'`: 45 testes aprovados. `npm run build`: aprovado. Não foi executado novo benchmark equivalente no equipamento do desenvolvedor; nenhuma meta de FPS ou stalls foi marcada como atingida.

## Captura adicional do desenvolvedor e perfil de CPU isolado

A [nova captura de voo baixo](benchmarks/phase03-12-4-part04-8/developer-flight-after-tree-index.json) (balanceado, 1920 × 1047, DPR 1, JSON, incremental) registrou 30,96 s, 453,50 m, 485 frames, 15,67 FPS, P95 101,9 ms, P99 1.367,3 ms, 10 stalls >250 ms e 11,95 s acumulados nesses stalls. O percurso final e o yaw diferem da captura anterior (328,72 m e yaw −3,37 contra 453,50 m e yaw −0,26). Portanto a melhora numérica não é A/B da mudança de código; os stalls >1 s persistem. O novo coletor marca a captura válida e comparável, com 25 amostras.

Para investigar uma operação executada dentro de `SpatialBuildings`, rodei o V8 CPU profiler em uma amostra isolada de dados reais (4.243 edifícios, 440 vias, 12 áreas de vegetação). [Stacks antes do cache](benchmarks/phase03-12-4-part04-8/trees-before-cache.cpuprofile) apontaram amostras em `MapData.index`, `segmentDistance` e `distanceToRings`, além de GC e leitura/parsing do arquivo de origem. Tempos de parede da execução: `createVegetationTreePositions` inicial 319,2 ms, `updateSpatialSnapshot` inicial 45,6 ms, mesma referência 10,3 ms, `updateUrbanSnapshot` 32,5 ms, nova lista de vias 291,5 ms para árvores. Os índices de obstáculos eram recriados mesmo quando as listas de edifícios, água e outras categorias não mudavam.

Um `WeakMap` por identidade da lista de feições agora reutiliza os índices de obstáculos imutáveis. Na [mesma amostra depois do cache](benchmarks/phase03-12-4-part04-8/trees-after-cache.cpuprofile), a nova lista de vias levou 90,3 ms para árvores (redução de 69% nesta reprodução isolada); o primeiro cálculo levou 263,8 ms. O algoritmo de colocação e a regra de distância foram preservados. Isso **não mede a pausa do navegador**: o perfil inclui custos do processo Node e não demonstra que árvores sejam a causa principal do stall de 1 s. Um trace do navegador durante o voo continua necessário para essa atribuição.

## Auditoria estática direcionada e trace do navegador

| Caminho | Trabalho encontrado | Estado da evidência |
| --- | --- | --- |
| `SpatialBuildings` → `createVegetationTreePositions` | Uma mudança de referência em qualquer lista de obstáculos recalcula todas as árvores; o índice de obstáculos agora é reutilizado por lista, mas as posições ainda são globais. | Custo da operação reproduzido no perfil V8 isolado; participação nos travamentos do navegador ainda desconhecida. |
| `updateSpatialSnapshot` | Percorre todas as feições e contribuições a cada publicação, mesmo quando a maioria das células conserva os mesmos objetos; compara árvores por `JSON.stringify`. | 10,2–10,3 ms com listas idênticas na amostra isolada; verificar no trace com o mapa completo. |
| `buildRoadNeighborhoods` | Reconstrói o conjunto global de junções e percorre todas as células quando o array de células muda; preserva as vizinhanças sem alterações por referência. | Possível amplificação de publicação, ainda sem medição atribuída. |
| `WorldStreamCache.compose` | Varre as entradas por categoria e recompõe apenas a categoria cujo conjunto de payloads mudou, mas cria um novo `MapSector` por publicação. | A composição isolada não comprova o custo de reconciliação React. |
| `RoadDetails` | `clearSegment` amostra segmentos e testa obstáculos; a entrada usa índice espacial e caches por referência de arrays de obstáculos. | Busca global linear foi evitada neste caminho; confirmar custo de geometria/colisores no trace. |
| `IncrementalHlod`, `RoadGeometry`, `SpatialCell` e `CellCollision` | Processamento por célula ou geometria local; `SpatialCell`/`CellCollision` estão memorizados. | Não foi encontrada outra busca integral repetida sobre o território nesses módulos; o custo de montagem e integração precisa do trace. |

As hipóteses desta tabela foram escritas antes da chegada do trace. A atribuição posterior das long tasks está registrada abaixo; operações menores continuam precisando de validação pós-correção.

Após o cache de índices, `npm test -- --run` aprovou 218 testes em 45 arquivos; a suíte Python aprovou 45 testes; `npm run build` passou. `git diff --check` não apontou problemas de whitespace. A comparação controlada de três revisões com três voos cada e o benchmark após este cache ainda não foram realizados.

## Baseline real do Chrome DevTools (20/12/2026)

O arquivo [trace GZIP](benchmarks/phase03-12-4-part04-8/chrome-devtools-baseline.json.gz) foi preservado (SHA-256 `239bd9c1012047db7e6cdff42384cd53e5b4ba385a231100453d9abc3806f61f`). O [resumo reproduzível](benchmarks/phase03-12-4-part04-8/chrome-devtools-baseline-summary.txt) foi gerado por `python3 tools/analyze_chrome_trace.py /home/ti/Downloads/performance`. A captura dura 21,89 s, no navegador de desenvolvimento com DevTools/React instrumentados; é um perfil de CPU real, mas **não** representa diretamente o build de produção.

| Medida da thread principal | Baseline |
| --- | ---: |
| Tarefas >50 ms | 53 |
| Tarefas >250 ms | 13 |
| Tarefas >1.000 ms | 7; 8.160,5 ms acumulados |
| `createVegetationTreePositions` inclusivo | 4.669,9 ms |
| `distanceToRings` inclusivo | 3.324,8 ms |
| `segmentDistance` próprio | 1.881,4 ms |
| `pointInRing` próprio | 1.109,7 ms |
| `SpatialBuildings` inclusivo | 5.571,8 ms |
| `DebugPanel` inclusivo | 2.196,5 ms |
| `MapSvg` inclusivo | 1.650,2 ms |
| `WorldWorkerPool.pump` inclusivo | 499,7 ms |
| `buildRoadNeighborhoods` inclusivo | 345,4 ms |
| `updateSpatialSnapshot` inclusivo | 132,7 ms |

Seis das sete tarefas >1 s passaram por `SpatialBuildings` → `createVegetationTreePositions`, com 756,8–798,8 ms de amostras por tarefa nessa função. A sétima, de 1.180,9 ms, foi dominada por frames `run`, `createTask`/instrumentação, integração do pool e GC; requer investigação separada. Tempos inclusivos se sobrepõem e não são somáveis. Rendering/layout/paint somaram muito menos que scripting na janela; isso não exclui upload GPU em outras capturas.

## Piloto offline de vegetação por página

`prepare_trees.ts` executa **uma vez, fora do jogo**, o mesmo algoritmo determinístico sobre o setor-fonte completo, registrando a área que gerou cada posição. `attach_tree_pilot.py` coloca posições nas páginas de vegetação existentes, preserva as demais páginas/DEM e atualiza tamanho e SHA-256 de cada recurso no manifesto. O contrato `treePilot` versão 1 identifica a seed `fnv1a-lcg-v1` e o hash da revisão-fonte; páginas inválidas são rejeitadas antes da publicação. `npm run geo:trees` reproduz o pacote para os três setores. O cache territorial continua controlando pedido, preparação, residência, cancelamento e descarte por página.

| Setor | Posições preparadas |
| --- | ---: |
| Matinhos Praia Central | 90 |
| Matinhos Faixa Urbana Expandida | 567 |
| Litoral conectado | 5.626 em 353 páginas de vegetação |

`WorldStreamCache.compose` conserva a referência de `preparedTrees` quando páginas de outras categorias mudam. `SpatialBuildings` passa as posições prontas ao particionamento, sem chamar a geração global durante a renderização dos mapas publicados. A atribuição final de cada árvore à célula visual ainda usa suas coordenadas reais; árvores que cruzam a borda da página permanecem nas posições calculadas com todos os obstáculos e árvores do setor, sem depender da ordem de download. Uma revisão geográfica nova deve regenerar o piloto offline; não há edição dinâmica das feições no gameplay.

No ensaio isolado `npm run benchmark:trees`, o setor completo produziu **paridade exata das 5.626 coordenadas**. Três gerações síncronas levaram 6.336, 7.351 e 7.423 ms no processo Node; reunir os arrays preparados levou 0,287, 0,174 e 0,119 ms (sem leitura/parse das páginas). Esta é uma comparação da operação, não de FPS ou stalls no navegador. O custo de parse das páginas e a reconciliação React permanecem no fluxo real.

## Publicações secundárias e instrumentação

`buildRoadNeighborhoods` retorna o mapa anterior quando todas as referências próprias de vias, edifícios e água das células continuam estáveis; páginas apenas de vegetação, POI ou árvores não refazem a topologia viária. O minimapa mantém caminhos SVG territoriais em uma subárvore memorizada por seleção espacial de 100 m; posição e direção do jogador continuam atualizando viewBox e marcador. A seleção recebe margem de 100 m de cada lado para preservar a cobertura durante o movimento. O F3 passou a exibir posição a 0,5 s, com callbacks estáveis e histórico SVG memorizado; a coleta bruta do benchmark continua por frame. Há opção de atualização visual a 0,5/1/2 s e botão para iniciar captura automatizada com o painel oculto.

Após o voo descrito abaixo, `updateSpatialSnapshot` passou a manter fragmentos e contribuições por categoria. Uma nova página de vegetação ou árvores preserva o estado de vias, edifícios, água e POIs por referência; a mesclagem final visita apenas IDs de células cujas contribuições mudaram. Dentro da categoria alterada ainda ocorre uma passagem pelas feições residentes, portanto esta alteração não conclui a publicação granular por página nem o orçamento global. O voo abaixo **precede** esta última mudança e não mede seu efeito.

Essas mudanças menores são motivadas pelas stacks do baseline, mas **ainda não têm A/B controlado de navegador**. O benchmark pós-correção abaixo valida um voo curto com F3 oculto; os demais percursos, a comparação F3 aberto/fechado, a continuidade física em pouso e as metas de FPS no equipamento de referência ainda precisam de medição equivalente. A Parte 01.4.8 e o aceite seguem abertos; 01.5–01.7 e Parte 02 continuam bloqueadas.

## Voo curto pós-piloto (20/12/2026)

No navegador local, entrei no helicóptero, liguei o motor, estabeleci altitude de aproximadamente 21 m AGL e executei o cenário automatizado `lowFlightShort` com F3 oculto. O [JSON exportado com timestamps](benchmarks/phase03-12-4-part04-8/flight-post-tree-pilot-30s.json) registra uma captura válida de 30,006 s e deslocamento de 619,5 m. A [captura de tela ao término](benchmarks/phase03-12-4-part04-8/flight-post-tree-pilot-30s.png) confirma veículo, rotor ativo e estado válido. Um problema independente encontrado durante a preparação foi corrigido em `SkinnedCharacter`: a limpeza do efeito chamava `uncacheRoot` sobre ações reutilizadas no replay de StrictMode e provocava exceção no `AnimationMixer` ao entrar no veículo. A limpeza agora para as ações e deixa o mixer/rig serem coletados no desmontar.

| Medida | Voo pós-piloto, F3 oculto |
| --- | ---: |
| Resolução / DPR / preset | 928 × 1020 / 1 / balanceado |
| FPS médio; frames | 38,89; 1.167 |
| Frame médio / P50 / P95 / P99 | 25,7 / 16,7 / 56,8 / 209,1 ms |
| Frame máximo | 779,6 ms |
| Frames >50 / >100 / >250 / >1.000 ms | 67 / 36 / 5 / 0 |
| Soma dos cinco frames >250 ms | 2.138,4 ms |
| Heap JS nas amostras | 217,6–556,3 MiB |
| Draw calls / triângulos ao fim | 73 / 677.905 |

O coletor marcou `valid: true`, `comparable: true` e registrou 29 amostras e 28 eventos. O sinal `comparable` valida a suficiência *desta* captura, não sua equivalência a outro arquivo. Houve streaming durante o percurso. A telemetria F3 exibiu geração de árvores em React de **0,0 ms** no mapa publicado, conforme esperado após o piloto offline. Não houve exceção de animação durante este voo.

A captura anterior do desenvolvedor usou 1920 × 1047, DPR 1, preset balanceado e percorreu 453,5 m com posição/direção diferentes; a referência ainda mais antiga usou preset ultra. Por isso, os 38,89 FPS e os cinco stalls não demonstram ganho causal frente a esses baselines. Faltam três repetições com percurso e viewport equivalentes, perfil pós-correção com stacks, condução, retorno, pouso, análise da sétima tarefa longa sem vegetação e teste de crescimento de memória. Também não foi concluída a migração de todas as etapas de integração para um orçamento global por frame; a publicação ainda entrega snapshots `MapSector` ao React. Nenhuma meta de aceite é declarada atingida.

Verificação final: `npm test -- --run` passou (221 testes em 45 arquivos), `.venv-geo/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'` passou (46 testes), `npm run build` passou e `git diff --check` não apontou problemas. Após a mudança de formato interno de `SpatialSnapshot`, a atualização em quente encontrou um snapshot da versão antiga; recarreguei a página e confirmei o mundo jogável carregado. A captura numérica acima foi feita antes dessa última mudança e precisa ser repetida para medi-la.
