# Fase 03.12.4 — Parte 01.4: estabilidade do mundo aberto

Data: 17/12/2026. Estado: implementação parcial; aceite e desempenho em mo5. Otimização dos colliders Rapier
Investigue especificamente o custo de criação e remoção dos colliders territoriais.

Avalie:
- Criação em lotes;
- Preparação antecipada;
- Reutilização quando aplicável;
- Simplificação das geometrias de colisão;
- Separação entre renderização e física;
- Diferentes raios de colisão para pedestres e veículos;
- Histerese para evitar criação e descarte repetitivos.
Durante a condução, os colliders devem estar disponíveis antes que o veículo alcance a região.

Durante o voo, priorize colisores necessários à trajetória e às áreas próximas de pouso, evitando carregar física detalhada de todo o território visível a partir do ar.

Não altere a dirigibilidade, suspensão, aderência, frenagem ou controle de voo já implementados.
6. Redução das reconstruções desnecessárias
Analise especialmente:
GeoWorld.tsx
StreamedGeoWorld.tsx
SpatialRendering.ts
RoadNeighborhood.ts
RoadGeometry.ts
RoadDetails.ts
WorldStreaming.ts
usePreparedResource.ts

Investigue se alterações em:
- Páginas vizinhas;
- Blocos DEM;
- LOD;
- Estado React;
- Arrays de referências;
- Presets;
- Posição do jogador;
estão provocando reconstruções integrais de recursos que poderiam ser preservados.

Implemente cache, invalidação seletiva e reutilização quando houver benefício comprovado.

Evite que uma atualização territorial irrelevante obrigue grandes conjuntos de ruas e edificações a serem reconstruídos.
7. Avaliação da subdivisão espacial
Avalie experimentalmente células de 800, 400 e 200 metros.

Não é necessário regenerar todo o litoral para realizar essa comparação.

Utilize uma amostra representativa de território urbano e compare:
Indicador	800 m	400 m	200 m
Tempo de geração	Medir	Medir	Medir
Maior custo de um job	Medir	Medir	Medir
Draw calls	Medir	Medir	Medir
Consumo de memória	Medir	Medir	Medir
Frequência de carregamento	Medir	Medir	Medir
Frametime	Medir	Medir	Medir
Considere uma arquitetura híbrida:
Célula territorial de 800 m
    ├── Subcélula de renderização
    ├── Subcélula de renderização
    ├── Subcélula de renderização
    └── Subcélula de renderização

O objetivo é reduzir o tamanho dos trabalhos individuais sem necessariamente alterar o particionamento geográfico já publicado.

Não migre completamente a arquitetura sem evidência de benefício.
8. Correção do ruído branco
As imagens anexadas a esta solicitação demonstram um artefato composto por pequenos pontos brancos distribuídos principalmente sobre o asfalto.

Utilize as imagens como referência visual para a reprodução.

Realize testes controlados mantendo posição, câmera e preset constantes e alterando individualmente:
1. Material procedural do asfalto;
2. Terreno DEM;
3. Geometria das ruas;
4. Marcações viárias;
5. Coberturas de cruzamentos;
6. Sombras;
7. Antialiasing;
8. DPR;
9. Configuração de profundidade da câmera;
10. Transições de LOD;
11. Texturas, filtragem e mipmaps.
Se necessário, substitua temporariamente o material do asfalto por um material sólido sem textura procedural para verificar se o artefato está relacionado ao shader ou à geometria.

Investigue também se o problema ocorre:
- Com o jogador parado;
- Durante a movimentação da câmera;
- Durante o carregamento de uma célula;
- Após a atualização do DEM;
- Em ruas básicas e detalhadas;
- Em diferentes regiões;
- Em diferentes presets gráficos.
Não realize alterações globais na profundidade da câmera, na altura das ruas ou na origem geográfica antes de confirmar a causa.

Apresente evidências de antes e depois.

Caso não seja possível reproduzir o problema no ambiente automatizado, implemente controles de diagnóstico suficientes para que o desenvolvedor possa realizar a reprodução no próprio computador.
9. Novo benchmark comparativo
Após as implementações, repita os mesmos percursos utilizados na baseline inicial.

Apresente uma tabela como:
Métrica	Antes	Depois	Variação
FPS médio	—	—	—
P95	—	—	—
P99	—	—	—
FPS 1% low	—	—	—
Maior frametime	—	—	—
Stalls acima de 100 ms	—	—	—
Stalls acima de 250 ms	—	—	—
Tempo de geração viária	—	—	—
Tempo de integração de geometria	—	—	—
Tempo de criação de colliders	—	—	—
Memória	—	—	—
Diferencie claramente:
- Resultados de microbenchmarks;
- Resultados de CPU isolados;
- Resultados durante gameplay;
- Resultados observados no hardware local;
- Resultados inconclusivos.
Não declare ganho de desempenho sem medições comparáveis.
10. Testes obrigatórios
Além dos testes existentes, implemente testes para as novas funcionalidades:
- Priorização das tarefas;
- Cancelamento de trabalhos obsoletos;
- Deduplicação;
- Transferência e reconstrução de buffers;
- Resultados recebidos após descarregamento de uma célula;
- Mudança de direção durante streaming;
- Teleporte com tarefas pendentes;
- Limite de concorrência;
- Limite de memória;
- Criação gradual de colliders;
- Continuidade territorial;
- Compatibilidade da geometria gerada pelo worker com a implementação original.
Execute novamente toda a suíte TypeScript, Python e o build de produção.
11. Documentação
Crie:
docs/PHASE_03_12_4_PART_04_2_REPORT.md

Atualize:
docs/ROADMAP.md
docs/ARCHITECTURE.md

Documente:
- Arquitetura dos workers;
- Operações removidas da thread principal;
- Operações que continuam síncronas;
- Estratégia de integração de recursos;
- Resultados dos benchmarks;
- Diagnóstico do ruído branco;
- Limitações;
- Procedimento de reprodução;
- Testes manuais ainda necessários.
12. Critérios de aceite
A Parte 01.4 somente poderá ser considerada pronta para aceite quando:
- [ ] Os principais gargalos estiverem identificados por medições;
- [ ] Operações pesadas tiverem sido efetivamente otimizadas;
- [ ] O streaming preditivo tiver sido validado em movimento;
- [ ] Os travamentos durante a caminhada tiverem sido reduzidos;
- [ ] Os travamentos durante a condução tiverem sido reduzidos;
- [ ] Os travamentos durante o voo tiverem sido reduzidos;
- [ ] A causa do ruído branco estiver identificada e corrigida;
- [ ] Não existirem regressões relevantes na física;
- [ ] O consumo de memória permanecer controlado;
- [ ] Os testes automatizados passarem;
- [ ] O desenvolvedor aprovar a experiência manualmente.
Não avance automaticamente para as melhorias das ruas ou edificações.vimento pendentes.

## 1. Diagnóstico inicial

O desenvolvedor relatou FPS geralmente aceitável, porém stalls ao carregar estruturas, sobretudo ao dirigir e voar, e pontos brancos nas superfícies. O benchmark anterior descartava qualquer intervalo de frame acima de 1 s. O F3 resumia janelas de 0,5 s, sem histórico gráfico ou contagem de stalls. O streaming usava posição, velocidade por 2 s e alvo veicular/teleporte; a admissão era limitada por quatro páginas por atualização, sem limite de tempo.

## 2. Causas identificadas

Confirmadas no código: `JSON.parse` e validação de páginas ocorrem na thread principal; seleção de páginas, `compose`, publicação React, geração de geometrias e criação de colliders também são síncronas. A construção de um job individual pode exceder o orçamento de `PreparationBudget`. O coletor anterior ocultava stalls acima de 1 s, impedindo diagnóstico confiável. Ainda não foi medida uma relação causal entre uma dessas operações e os stalls observados no computador do desenvolvedor. O ruído branco não foi reproduzido: esta solicitação continha somente o texto, sem as capturas mencionadas. A correção visual permanece aberta.

## 3. Arquitetura implementada

`FrameHistory` conserva 30 s de intervalos reais, calcula P50/P95/P99, 1%/0,1% low, máximo e contadores acima de 33,3/50/100/250 ms. O F3 desenha os últimos 240 frames e registra um evento territorial recente ao lado do pico quando há proximidade temporal. Eventos de `JSON.parse`, preparação de geometria/colisor, seleção e publicação territorial acima de 8 ms são anotados. A aba oculta zera o histórico; a captura já rejeita perda de visibilidade e agora preserva stalls reais acima de 1 s. O streaming projeta a trajetória com velocidade, considera câmera e altitude e limita a admissão de páginas a 3 ms por ciclo, além da contagem existente. Nenhuma mudança na física dos veículos ou na escala geográfica.

## 4. Arquivos criados e modificados

Novos: `src/core/world/FrameHistory.ts`, `tests/frame-history.test.ts`, este relatório. Modificados nesta rodada: `src/core/GameWorld.tsx`, `src/core/world/FrameBenchmark.ts`, `src/core/world/StreamedGeoWorld.tsx`, `src/core/world/WorldStreaming.ts`, `src/core/world/usePreparedResource.ts`, `src/interface/debug/DebugPanel.tsx`, `tests/road-consolidation.test.ts`, `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`. O workspace já continha muitas alterações pendentes antes desta rodada; nenhuma foi descartada.

## 5. Comparações visuais

Não houve captura antes/depois nesta execução. O gráfico F3 é novo; não há evidência visual para afirmar eliminação dos pontos brancos. Os controles de camadas existentes permitem isolar vias, marcações, terreno, água e sombras durante a reprodução.

## 6. Benchmarks anteriores e posteriores

O relatório da Parte 01.3 contém amostras de CPU da geração viária, não um percurso controlado comparável. Não há medições A/B pós alteração no mesmo hardware, preset, resolução e trajeto. Portanto não se declara ganho de FPS, P95/P99 ou eliminação de stalls. O F3 agora exporta timestamps suficientes para essa comparação.

## 7. Impacto CPU, GPU e memória

CPU: cálculo dos percentis e contadores a cada 0,5 s em até ~30 s de frames; seleção territorial continua a cada ~200 ms. O limite de 3 ms cobre apenas admissão de páginas, não geração de geometria ou commit React. GPU: geometria e materiais não foram modificados. Memória: histórico de ~30 s e gráfico de 240 amostras; heap JS aparece somente onde `performance.memory` está disponível. Não há medição de RAM/VRAM real.

## 8. Testes automatizados

`npm test -- --run`: 188/188 testes, 36 arquivos. `.venv-geo/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'`: 42/42. `npm run build`: aprovado, com aviso preexistente de chunk `GameWorld` acima de 500 kB. O Python global não possui `rasterio`/`shapely`; a suíte usa o ambiente `.venv-geo` do projeto.

## 9. Validação manual

O preview local abriu o mapa `litoral-conectado` e o F3 mostrou as novas métricas e o gráfico. Uma janela de inspeção não controlada mostrou P95 de 56,4 ms, máximo de 196,8 ms na janela de 30 s, 1 frame acima de 100 ms e 4.316 ms acumulados em 121 construções viárias. Esses números não são benchmark A/B e não isolam a causa do pico. Pendente no hardware do desenvolvedor: caminhada, corrida, carro, viatura, helicóptero, travessia de células e inspeção do ruído branco. Testes unitários e build não substituem essa verificação.

## 10. Limitações e pendências

O perfil por subsistema ainda não cobre tempo real de upload GPU, compilação de shaders, GC, montagem de collider individual ou minimapa. A associação de pico ao último evento interno é heurística. O cache DEM e o commit React podem produzir picos. O raio aéreo é limitado pelo teto de páginas/memória. Não houve avaliação comparativa de células 800/400/200 m nem migração para Worker. Não alterar tamanho das células sem medir custo de reconstrução e memória. A causa dos artefatos brancos permanece indeterminada; floating origin e alterações globais de profundidade não estão justificadas.

## 11. Reprodução

Inicie `npm run dev`, abra o jogo e F3. Escolha o mapa litoral conectado e anote resolução/preset. Use o painel para capturar três repetições de 30 s por cenário e exporte o JSON. Repita parado, em caminhada, dirigindo e em voo; cruze várias células, retorne e faça teleporte. Compare P95/P99, máximos, contadores >100/>250 ms, memória, eventos e células pendentes com o mesmo percurso. Ao ver pontos brancos, capture imagem e posição, e desligue uma camada F3 por vez (vias, marcações, terreno, água, sombras) mantendo câmera e preset. Repita com DPR e shadow map de diagnóstico. Os ensaios devem ser feitos no hardware local; velocidades não suportadas devem ser registradas como limitação.

## 12. Recomendação de continuidade

Concluir a Parte 01.4 com perfil controlado em movimento, atribuição dos picos a operações concretas e correção comprovada do ruído branco. Manter Parte 01.5/01.6/01.7 no roadmap. A Parte 02 de edificações continua bloqueada até aceite explícito do desenvolvedor.
