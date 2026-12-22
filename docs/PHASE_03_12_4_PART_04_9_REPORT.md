# Fase 03.12.4 — Parte 01.4.9 (em andamento)

## Evidência recebida

O [voo baixo de 30 s do desenvolvedor](benchmarks/phase03-12-4-part04-9/developer-flight-30s.json) foi feito em 1920 × 1047, DPR 1, preset balanceado e modo JSON. Registrou 626,64 m, 324 frames, 10,76 FPS médios, P50 76,9 ms, P95 322,2 ms, P99 402,6 ms, máximo 900,4 ms, 23 frames >250 ms (8.446,7 ms acumulados) e nenhum >1 s. O heap amostrado variou de 323 a 516 MiB. Entre a primeira e a última amostra houve 20 publicações, 5,1 ms de composição, 10.429,9 ms de intervalo render→layout, 67 respostas de worker, 69,3 MB de buffers de saída, 1.984,7 ms acumulados em `postMessage` e 60 novas construções de geometria viária. O intervalo render→layout inclui processamento e espera; não é tempo exclusivo de commit React.

`performance2` (SHA-256 `4de660dbbaabc43016c43d0cf9e0cc8c44c7694e4bf2fc7e4e81db403e640412`) é a mesma captura de 21,89 s com source maps adicionais. O resumo gerado por `analyze_chrome_trace.py` foi idêntico ao [baseline anterior](benchmarks/phase03-12-4-part04-8/chrome-devtools-baseline-summary.txt): 53 tarefas >50 ms, 13 >250 ms, sete >1 s, e as mesmas amostras de CPU. Não é perfil pós-correção.

## Integração por deltas: piloto compatível

`TerritoryDeltaRegistry` guarda registros versionados por ID de recurso, célula e categoria. A versão usa o SHA-256 da página publicada quando disponível. A adição e remoção de páginas em `WorldStreamCache` geram deltas; respostas canceladas não geram. O registro preserva as listas de outras células e categorias por referência, e a composição só achata a categoria invalidada, na ordem do manifesto. O piloto mantém `MapSector` como contrato de saída, preservando o fluxo React atual. O benchmark exporta contagens de deltas e células tocadas.

Os testes cobrem ordem de chegada, cancelamento, descarte, árvore associada à página, paridade da composição e identidade das categorias/células intactas. A reconciliação 3D ainda recebe um novo `MapSector` por publicação. O registro é a base para uma migração posterior por célula; não removeu essa última publicação global.

Na cena, `SpatialBuildings` conserva o objeto de visibilidade de cada célula cujos valores de LOD, colisão e visibilidade não mudaram. Um `SpatialCellEntry` memorizado reúne visual e colisão para evitar reconciliar esse contêiner quando célula, vizinhança, DEM e opções conservam as referências. Isso ainda deixa a seleção e o mapeamento da lista de células no componente pai. A captura de voo abaixo inclui essa mudança.

## Orçamento e atribuição de custos

Seleção, admissão e preparação de páginas passam por `PreparationBudget`, compartilhado com geometria, detalhes, colisores e publicação. Preparação essencial ao início/teleporte tem prioridade; uma tentativa opcional adiada por dois ticks ganha prioridade para evitar fome. O teto é **suave** (4 ms em trabalho comum, 8 ms no caminho urgente): uma operação indivisível pode excedê-lo. Upload GPU, remoção de colliders, conclusão de `postMessage` e atualização do minimapa ainda não estão na mesma fila. Não há reivindicação de orçamento global completo.

O benchmark agora exporta contagem, total, máximo e última duração de seleção de páginas, reconciliação, preparação, composição, `setState`, particionamento espacial, vizinhança viária, render ativo de `LoadedMap` pelo React Profiler, tempo de render até commit, intervalo render→layout, geometria e colisores. Há contadores de render comprometido, montagem e desmontagem de HLOD, célula visual e colisão; o pool conta também chamadas de entrega de resultados ao React. `HlodBuildings` evita render por mudança apenas de outras categorias quando edifícios, terreno e opções permanecem iguais. As métricas de render podem contar tentativas de desenvolvimento e se sobrepor; o Profiler não mede isoladamente o commit React nem upload GPU. A duração da entrega de resultados mede só a chamada de callback, não a reconciliação posterior.

## Contexto DEM enviado aos workers

O pool de workers enviava novamente o DEM base inteiro quando mudava a assinatura de blocos locais. Agora cada worker recebe o DEM base uma vez por identidade de setor; tarefas posteriores enviam apenas blocos DEM novos que interceptam as vias da célula com margem de 100 m. O worker conserva até 64 blocos e reconstrói um mapa local para a tarefa. Resultados de malha continuam em buffers transferíveis; nenhum worker foi removido. Foram adicionados contadores de remessas do DEM base, blocos e bytes numéricos estimados. Um teste compara posições e normais produzidas com o contexto completo e o contexto local; o smoke test do jogo carregou sem erro de worker.

Na captura estacionária local abaixo, após o carregamento, os contadores eram duas remessas do DEM base, 30 blocos e 2,6 MiB estimados de amostras DEM; `postMessage` acumulava 397 ms desde o início da sessão. Esses números **não** são comparação A/B com o voo do desenvolvedor, pois navegador, viewport, trajetória e janela diferem. O contador de 69,3 MB no benchmark do desenvolvedor mede buffers de saída dos workers; esta mudança reduz sobretudo a clonagem de contexto de entrada.

## Piloto viário offline VCRD1

O formato `VCRD1` contém cabeçalho versionado com ID, SHA-256 da página de origem, LOD, qualidade, variante de opções e fonte do DEM, seguido por buffers `float32` de posições e normais por camada. O [piloto `1_1_roads`](benchmarks/phase03-12-4-part04-9/litoral-conectado-1_1.vcrd1) cobre 78 vias e 33.552 triângulos em quatro camadas estruturais no preset balanceado, LOD próximo, sem detalhes dependentes de vizinhança. `npm run geo:roads-pilot` regenera o arquivo; `npm run benchmark:roads-pilot` verifica paridade exata dos floats.

Na execução Node isolada, gerar a malha levou 93,4/128,4/109,3 ms e decodificar o binário levou 17,6/33,6/4,6 ms em três rodadas. O binário ocupa 2.416.335 bytes (431.442 em GZIP), frente a 11.807.500 bytes de JSON numérico (915.056 em GZIP). O piloto **não é carregado pelo jogo** e não mede FPS, custo de rede ou detalhes viários. Falta validar o contexto real de DEM, junções, calçadas e LOD antes de integrá-lo.

## Validação nesta rodada

O [benchmark estacionário local com F3 oculto](benchmarks/phase03-12-4-part04-9/local-idle-instrumentation-30s.json) confirmou a exportação das novas etapas: 30,01 s, 1.799 frames, 59,94 FPS, P95 18,8 ms, nenhum frame >50 ms, 1280 × 720, preset balanceado. Não houve novas publicações durante sua janela de coleta; os totais das etapas incluem a inicialização anterior. Portanto essa amostra valida a instrumentação, **não** os stalls de voo ou uma redução causal.

O [voo curto local com F3 oculto](benchmarks/phase03-12-4-part04-9/local-helicopter-low-flight-30s.json) percorreu aproximadamente 616 m em 30,01 s, em 1280 × 720, DPR 1 e preset balanceado. A captura foi marcada válida: 1.269 frames, 42,28 FPS médios, P50 16,6 ms, P95 50,3 ms, P99 135 ms, 66 frames >50 ms, 18 >100 ms, quatro >250 ms e pico de **1.048,3 ms**. Houve 11 publicações no intervalo amostrado, 18 páginas adicionadas e 19 removidas. O tempo de composição de categorias cresceu 4,1 ms; seleção de páginas, 84,4 ms; vizinhança viária no render, 549,9 ms; render ativo do `LoadedMap` pelo Profiler, 4.476,7 ms em 223 chamadas; intervalo render→layout, 2.311,3 ms. As métricas podem se sobrepor e o intervalo render→layout inclui espera. Os contadores registraram 202 renders comprometidos de `SpatialCellEntry`, 197 de `SpatialCell` e 15 de `CellCollision`, mas não identificam a causa de cada render. No mesmo intervalo, houve 76 respostas de worker, 34,1 MB de buffers de saída e 113,3 ms de `postMessage`; o DEM enviado acrescentou 22 blocos (aproximadamente 192 KiB de amostras numéricas) sem reenvio da base. A [imagem da sessão](benchmarks/phase03-12-4-part04-9/local-helicopter-capture.png) mostra o helicóptero em voo sobre a área urbana.

O voo local **não é um A/B controlado** contra o benchmark do desenvolvedor: resolução, sessão, posição inicial e percurso diferem. O pico superior a 1 s demonstra que a meta de eliminar esses stalls ainda não foi atingida. É necessário um novo trace dessa versão para atribuir esse pico a uma stack de CPU ou a uma espera específica.

`npm test -- --run`: 224 testes em 47 arquivos aprovados. Suíte Python: 46 testes aprovados. `npm run build`: aprovado. `git diff --check`: aprovado.

Ainda faltam voos equivalentes no equipamento do desenvolvedor, perfil novo em desenvolvimento e produção, medição de CPU/commit/GPU no deslocamento, integração real de malhas viárias offline, fila coordenada para todos os recursos, cinco minutos de estabilidade e testes de retorno/pouso. A Parte 01.4 continua aberta, sem aceite; 01.5–01.7 e Parte 02 permanecem bloqueadas.
