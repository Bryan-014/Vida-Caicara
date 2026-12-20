# Fase 03.12.4 — Parte 01.4.7: piloto territorial e estabilidade

## Escopo e resultado

A Parte 01.4 permanece **aberta**. Esta rodada integra experimentalmente cinco páginas VCBS1 e quatro grupos de malha estrutural VCBM1, preservando o JSON para fallback. O modo é selecionável no F3; o setor publicado e a física veicular não foram substituídos em todo o mapa. A aparência das edificações passa a derivar de uma identidade visual comum nos formatos e níveis de detalhe. Picos acima de 250 ms ainda ocorrem em voo e não há aceite de desempenho do desenvolvedor.

## Ciclo de streaming e hipótese dos stalls

O ciclo observado contém seleção, cache/admissão, leitura, parse ou descompressão, composição, publicação React, preparação de HLOD/vias/física, integração Three e descarte. A medição antiga de publicação (`onLoaded`) cobria apenas a composição síncrona e chamada de estado. Esta rodada adicionou uma sonda render→layout para a atualização do setor e incluiu contagens e tempos no JSON de benchmark. Esse tempo é uma aproximação do custo de renderização/commit React, não um perfil de upload GPU, GC ou compilação de shader.

Nos três voos piloto de 120 s com cadência padrão de 1 s, os intervalos medianos entre frames acima de 250 ms foram 1.039 ms (JSON), 1.068 ms (VCBS1) e 1.052 ms (VCBM1). Respectivamente, 60%, 75% e 82% dos intervalos ficaram entre 850 e 1.250 ms. A coincidência de períodos torna a publicação e seus efeitos posteriores uma hipótese forte, mas não identifica isoladamente a operação culpada. O experimento de cadência controlada e a sonda adicional são registrados abaixo.

`PreparationBudget` agora impede que uma publicação não essencial ocorra no mesmo frame de preparação geométrica ou de detalhes. Detalhes aguardam se já houve trabalho pesado nesse frame; publicação inicial e alterações imediatas de física/DEM conservam prioridade. Isso coordena três classes de trabalho, sem afirmar que o orçamento já controla admissão, callbacks assíncronos, upload GPU, descarte e todos os colliders. A estrutura de 100 m do HLOD permanece, e a representação anterior continua visível até a nova entrada ficar pronta. A reserva de 40 geometrias para veículo permanece.

### Experimento controlado de cadência

Dois voos válidos no mesmo build, GPU, viewport, qualidade e corredor partiram de X 840–841 / Z −915 m, a cerca de 43 m AGL, percorrendo aproximadamente 3 km. Os JSONs são [1 s](benchmarks/phase03-12-4-part04-7/cadence-1s.json) e [0,5 s](benchmarks/phase03-12-4-part04-7/cadence-0_5s.json). O intervalo configurado não iguala necessariamente o intervalo efetivo: o orçamento posterga publicações quando houve preparação pesada no frame.

| Cadência configurada | Publicações na captura | FPS | P95 | P99 | Stalls >250 ms | Mediana entre stalls | Render→layout acumulado |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 s | 109 | 30,06 | 52,3 ms | 518,0 ms | 87 | 1.084 ms | 47,1 s |
| 0,5 s | 138 | 24,09 | 79,1 ms | 560,2 ms | 104 | 807 ms | 61,1 s |

Com 1 s, 66% dos intervalos entre stalls ficaram em 850–1.250 ms. Com 0,5 s, só 19% ficaram nessa faixa; 22% passaram a 400–650 ms. O deslocamento do período e o aumento de publicações, tempo render→layout e stalls **implicam o ciclo de publicação**, mas não provam que a chamada de composição ou o commit, isoladamente, sejam a única causa. A sonda mede espera entre início do render e layout, incluindo eventual escalonamento; não equivale a tempo exclusivo de CPU React. A cadência de 0,5 s piorou a fluidez, portanto o padrão permanece em 1 s. O próximo passo corretivo é dividir a reconciliação/publicação de páginas ou categorias sem atrasar física, com perfil de Long Tasks, GC e GPU para confirmar o custo dominante.

## Pipeline offline e formatos

`pilot_building_structure.py` lê as páginas geográficas, usa a mesma paleta JSON do cliente e emite o cabeçalho VCBS1 versionado, coordenadas em metros com precisão de milímetros, alturas/elevações, IDs, classificação e cores determinísticas. Metadados que não cabem no formato compacto ficam em um sidecar comprimido. O manifesto lateral registra SHA-256 do binário descomprimido e do JSON fonte. O decoder TypeScript rejeita versão, comprimentos, índices, coordenadas, IDs ou hash incompatíveis. `BuildingPageWorker` baixa, descomprime, valida e reconstrói fora da thread principal; `StreamedGeoWorld` valida o resultado antes de publicar e recorre ao JSON se o piloto falhar. Apenas as páginas `1_1`, `1_2`, `1_3`, `1_4` e `6_41` de edifícios entram nessa seleção.

`pilot_building_mesh.py` prepara quatro grupos estruturais de 100 m da página `1_1` em VCBM1. O pacote guarda posições, normais, índices, grupos por material, bounds, IDs de grupo e hash da fonte. Os grupos abrangem 46 edificações, 2.343 vértices/índices, 70.043 bytes descomprimidos e 13.497 bytes comprimidos. O cliente usa os buffers apenas quando a lista de IDs é exatamente a da fonte; caso contrário, constrói a geometria pelo caminho incremental existente. O piloto mantém paredes e telhados compatíveis com a geometria do runtime, mas não antecipa fachadas, UVs/atlas, colisores Rapier ou todos os LODs.

| Cinco páginas piloto | Bytes |
| --- | ---: |
| JSON original | 1.237.748 |
| JSON comprimido com zlib nível 9 | 277.457 |
| VCBS1 comprimido | 245.719 |
| Sidecar de metadados comprimido | 71.709 |
| VCBS1 + sidecar | 317.428 |

O binário isolado é menor que o JSON comprimido, mas o pacote funcional com sidecar é **14,4% maior**. A economia de 74,4% citada contra JSON sem compressão não demonstra vantagem de rede sobre JSON comprimido. VCBM1 acrescenta 13.497 bytes para apenas quatro grupos. A vantagem pretendida da malha é evitar triangulação durante gameplay; a integração Three e upload continuam na thread principal. Não há motivo medido para converter as 122.802 edificações.

## Identidade visual e LOD

`buildingPalette.json` contém paredes e telhados de branco, areia, concreto, ocre, terracota, vermelho, azul, verde, marrom e tijolo. `buildingVisualIdentity` deriva cor, acento, acabamento e semente do tipo e ID. JSON, VCBS1, VCBM1 e HLOD consultam essa definição. O gerador de raster também usa a função de cor do pipeline VCBS1; os 8 tiles de `matinhos-praia-central` e 66 de `matinhos-urbano-expandido` foram regenerados nas três resoluções. O litoral conectado não possui raster local dessa classe e usa HLOD/proxies. Volumes intermediários recebem `instanceColor` por edificação e uma laje de telhado apenas onde a geometria próxima possui telhado; o agregado usa a cor predominante. Texturas de acabamento agora modulam a luminância neutra ao redor da cor estrutural, evitando que a cor RGB da textura a multiplique novamente. Materiais são compartilhados por cor/acabamento.

Foram capturados o mesmo enquadramento próximo em [JSON](benchmarks/phase03-12-4-part04-7/palette-near-json.jpg), [VCBS1](benchmarks/phase03-12-4-part04-7/palette-near-vcbs1.jpg) e [VCBM1](benchmarks/phase03-12-4-part04-7/palette-near-vcbm1.jpg). O teste de round-trip confere IDs, paredes, alturas, elevações e footprints com tolerância de 0,003 m. A validação visual em caminhada, carro, voo, retorno de célula, troca de preset e raster panorâmico ainda é parcial; não se declara ausência de troca cromática em todas as transições.

## Ensaios de voo no mesmo hardware

Preview de produção no Chromium 156, Linux, AMD Radeon Graphics, 12 threads, viewport 928 × 1020, DPR 1, qualidade ultra, HLOD incremental, helicóptero entre 43 e 70 m AGL. Os três percursos são válidos, mas começam em posições diferentes e atravessam densidades distintas; diferenças de FPS **não são ganho causal do formato**. Os arquivos brutos contêm timestamps, telemetria por segundo e eventos: [JSON](benchmarks/phase03-12-4-part04-7/flight-json.json), [VCBS1](benchmarks/phase03-12-4-part04-7/flight-binary.json), [VCBM1](benchmarks/phase03-12-4-part04-7/flight-mesh.json).

| Formato | Distância | FPS | P95 | P99 | Máximo | Frames >250 ms | Draw calls | Triângulos |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| JSON | 3.047 m | 29,94 | 51,9 ms | 534,0 ms | 653,6 ms | 88 | 49 | 542.924 |
| VCBS1 | 2.799 m | 24,78 | 65,2 ms | 658,2 ms | 841,0 ms | 86 | 57 | 582.297 |
| VCBM1 | 2.839 m | 25,01 | 61,4 ms | 627,1 ms | 822,0 ms | 90 | 55 | 578.187 |

Um [voo prolongado de 300 s](benchmarks/phase03-12-4-part04-7/long-flight-0_5s.json) na cadência experimental de 0,5 s percorreu **8.222 m**, válido, em faixa progressivamente menos densa: 49,81 FPS, P95 35,2 ms, P99 60,2 ms, máximo 603,8 ms e **95 stalls >250 ms**. Houve 731 jobs de worker, 386,5 MB de buffers transferidos e 7,0 s de `postMessage`; apenas duas construções estruturais e duas de detalhes. O heap amostrado foi 385→264 MiB, pico 651 MiB; geometrias 237→225, texturas 14→14 e colliders 79→10. Não houve crescimento líquido no trajeto, mas os picos persistem sem reconstrução estrutural relevante. A densidade, o ponto de partida e a cadência diferem da referência 01.4.6, portanto 49,81 FPS não constitui melhora A/B frente aos 39,46 FPS anteriores.
O limite de cache por bytes e o cancelamento do worker piloto foram adicionados após essas capturas; seus efeitos de desempenho ainda precisam de ensaio específico.

Após o build final, a pedido do desenvolvedor, foi adicionado o cenário **voo baixo curto de 30 s** com os mesmos comandos físicos e mínimo de deslocamento de 50 m. A [captura final](benchmarks/phase03-12-4-part04-7/flight-final-30s.json) e sua [imagem](benchmarks/phase03-12-4-part04-7/flight-final-30s.jpg) foram válidas: 585 m, 26,44 FPS, P95 64,8 ms, P99 515,5 ms, máximo 701,1 ms e 20 stalls >250 ms. Houve 24 publicações e 106 jobs de worker durante as amostras; o trecho inicial denso teve em média 191 draw calls e 932.535 triângulos. O heap 280→512 MiB nessa janela curta reflete aumento de residência ao avançar pela região e não demonstra vazamento sem uma captura de retorno. A tentativa de condução anterior foi descartada porque o carro ficou preso contra uma edificação; não foi usada como benchmark válido.

As quatro integrações VCBM1 foram confirmadas pelo contador F3. Métricas de leitura, descompressão, decode, bytes e transferência do worker piloto são exportadas quando uma página piloto é carregada; os totais do pool viário permanecem separados. O heap JS não representa VRAM. A capacidade do cache estrutural caiu de 24 para 12 grupos e há reserva de geometria para vias antes da prontidão da célula; isso impediu saturação na carga inicial, mas pode aumentar reconstruções na volta. Os caches HLOD passam a estimar bytes de atributos e matrizes, com limites proporcionais ao preset (estrutura 4/8/12/16 MiB, detalhes 3/6/9/12 MiB) e descarte LRU de grupos não solicitados. A seleção territorial já conserva páginas residentes por mais 160 m de histerese, inclusive no retorno pelo caminho recente. Recursos visíveis não são expulsos para cumprir o limite suave; dados geográficos, workers, texturas e colliders ainda carecem de orçamento em bytes unificado.

O contador `transferBytes` do piloto cobre buffers de malha transferidos sem cópia; os objetos de edifícios reconstruídos ainda seguem por structured clone e seu custo de transferência não é quantificado por esse contador. A telemetria antiga guardava apenas a última página; o acumulador adicionado nesta rodada registra páginas, grupos, bytes e tempos por sessão para capturas futuras. Um exemplo observado na página `1_4` VCBS1 foi 33.291 bytes baixados, 4,4 ms de leitura, 1,5 ms de descompressão e 1,5 ms de validação/decode, total 7,5 ms no worker. Essa amostra não equivale ao tempo de integração na GPU ou à carga inicial total.

## Vias, memória e pendências

O voo de cinco minutos da 01.4.6 concluiu 754 jobs viários e transferiu 436 MB com apenas quatro construções estruturais no trecho menos denso. A amostra isolada de 150 vias da 01.4.2 produziu 10,66 MB de buffers em 12 células de 800 m, com maior job de 82,1 ms; subdivisão em 400 m manteve 10,73 MB e reduziu o maior job a 27,6 ms, ao custo de 127 lotes contra 55. Em 200 m foram 10,91 MB, 7,6 ms e 333 lotes. Esses lotes não equivalem a draw calls e a amostra não mede frames. [Medições de origem](PHASE_03_12_4_PART_04_2_REPORT.md). Os dados indicam que **vias merecem prioridade no próximo piloto offline** em relação à expansão do VCBS1, sobretudo por trabalho repetido em movimento. A geometria ajustada ao DEM e o contexto de vizinhança exigem hash de fonte/DEM, teste de borda e equivalência visual/física antes de empacotar vias em produção. As células publicadas de 800 m continuam; grupos estruturais internos são de 100 m. Subdividir integração não implica multiplicar draw calls, mas VCBM1 ainda usa a agregação atual por material.

Continuam pendentes: orçamento global para todos os estágios, orçamento de memória por capacidade do dispositivo fora do HLOD, custo real de upload/GC/GPU, condução válida e cinco minutos nos três modos, regressão em hardware alvo, causa do ruído branco e reprodução do `Maximum update depth exceeded`. Não iniciar 01.5–01.7 nem Parte 02 antes da validação do desenvolvedor.

## Verificações

`npm test -- --run`: 44 arquivos, 216 testes aprovados. Após adicionar o cenário curto, `tests/movement-benchmark.test.ts` passou com 2 testes e `npm run build` passou novamente. `.venv-geo/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'`: 45 testes aprovados, inclusive round-trip do piloto e cor do raster. O navegador integrado abriu o litoral conectado nos três modos piloto antes do ajuste final de cache; o build final abriu e concluiu a captura curta válida. Não apareceu novo `Maximum update depth exceeded` no console desta sessão; isso não comprova correção do erro intermitente. O ruído branco também não foi isolado visualmente.
