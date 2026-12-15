## Retomada — 14/12/2026 · roadmap 1.3

Roadmap consolidado com distinção entre o pacote territorial (relatórios 04.x, correspondente principalmente a 03.7–03.10) e controles futuros. A nota de autorização da 03.5 foi explicitamente marcada como histórica. Documento anterior arquivado em `archives/ROADMAP_PRE_1_3.md`. Nenhum Git disponível nesta cópia; não houve commit.

Incremento implementado: `WorldStreamCache.compose` conserva referências dos arrays quando os payloads daquela categoria não mudaram. Publicar vias/vegetação deixa de invalidar a hierarquia de edifícios. `IncrementalHlod.ts` produz snapshots imutáveis e reaproveita feições preparadas e pais de 800 m inalterados, mantendo folhas de 100 m. Apenas pais modificados são reconstruídos; remover células elimina referências do próximo snapshot. A varredura dos edifícios residentes permanece linear, portanto não é custo O(1).

O cache geométrico HLOD agora acompanha a identidade do setor, não cada objeto composto. Versões por identidade de feição invalidam detalhes e proxies quando uma feição recarrega com o mesmo ID; histórico de seleção remove IDs descarregados. Bounds por grupo usam WeakMap. O limite existente de 96 entradas e fila de dois trabalhos/4 ms permanece, sem prometer interrupção de um trabalho síncrono longo. Atualização de snapshot é pura e a referência reutilizável é publicada no layout effect, evitando modificar o snapshot anterior em render descartado.

**Validação desta retomada:** 114 testes frontend, 36 Python e build aprovados. Novos testes verificam reutilização por categoria/pai, mudança de versão com ID igual, descarregamento, equivalência com hierarquia integral e render descartado. `tools/benchmark/incremental-hlod.ts` e `benchmarks/phase04-incremental-hlod.json`: 15.027 edifícios reais, entrada de um pai, 50/51 pais reutilizados; cinco amostras após aquecimento, CPU incremental 4,90–6,79 ms contra 21,54–40,34 ms integral. Ordem fixa e JIT limitam extrapolação; nenhuma afirmação de FPS/GPU. Sem testes/build concorrentes ao ensaio.

Inspeção visual desta retomada: a Faixa Expandida abriu com personagem, edificações, vias, HUD e minimapa; console sem erros capturados. Não houve benchmark de FPS nem validação de sessão longa nesta rodada.

**Escopo ainda aberto:** particionamento espacial de outras camadas continua global; DEM ainda integral; sem orçamento global de GPU/colisores, novas regiões ou oceano. Este incremento não encerra 04.1 nem a Fase 04. Próxima unidade é estabilizar o particionamento por célula e dividir o DEM mantendo triângulos/bordas e prontidão física. Texturização definitiva, controles, instaladores e gameplay não iniciados. O checkpoint abaixo é histórico de 13/12 e seus números de teste/build não substituem os desta retomada.

# Vida Caiçara — Fase 04: checkpoint parcial

13/12/2026. **A Fase 04 solicitada não está concluída. Nenhum dos cinco marcos possui aceite integral.** Foi implementado um piloto funcional de streaming por categoria em Matinhos, com base para hidrografia e melhorias incrementais do mapa. A infraestrutura ainda não suporta publicar as cinco regiões continuamente com todos os orçamentos e garantias pedidos. Não confundir a entrega deste checkpoint com a conclusão do escopo autorizado.

## Estado dos marcos

| Marco | Estado verificável |
|---|---|
| [04.1](PHASE_04_1_REPORT.md) | Piloto nos dois recortes existentes, páginas assíncronas, limite residente, cancelamento, prioridade física e descarregamento; DEM em blocos e orçamento geométrico global pendentes |
| [04.2](PHASE_04_2_REPORT.md) | Limites OSM reais consultados; nenhuma região adicional importada |
| [04.3](PHASE_04_3_REPORT.md) | Classificação/hole masking, água animada simples, distinção de água calma e largura estimada no pipeline; oceano/coast mask regional pendentes |
| [04.4](PHASE_04_4_REPORT.md) | Mapa SVG limitado por viewport/escala, minimapa residente e teleporte integrado ao carregamento local; mapa/teleporte entre municípios pendentes |
| [04.5](PHASE_04_5_REPORT.md) | Testes/build e ensaio CPU concluídos; matriz visual e benchmark sustentado pendentes |

## Inspeção do estado anterior

Teleporte estava implementado (`Teleport.ts`, Player, F3 e mapa). Também existiam `TerritorialRaster`, cache de texturas, geometria raster alinhada ao DEM, gerador de tiles e testes. Portanto a ausência dessas funcionalidades na documentação da 03.5 estava desatualizada. Sua existência não comprovava aceite da 03.6: não foi encontrado relatório próprio final, nem benchmark raster válido em `docs/benchmarks`. Preservados dados, demonstração, Praia, HLOD, presets, controles, voo e StrictMode.

Esta cópia não possui metadados Git: `git status` retorna “not a git repository”. Nenhum repositório foi inicializado, nenhuma alteração preexistente foi removida e nenhum commit foi criado.

## Recursos e cobertura real

| Medida | Praia Central | Faixa expandida |
|---|---:|---:|
| Área do recorte projetado | 3,2015 km² | 62,2482 km² |
| Edificações | 2.532 | 15.027 |
| Vias exportadas | 605 | 2.914 |
| Soma das centerlines exportadas | 45,516 km | 251,150 km |
| Feições de água | 9 | 92 |
| Células proprietárias com recursos | 8 | 56 |
| Páginas por categoria | 27 | 154 |
| Base JSON | 96.613 bytes | 1.053.697 bytes |
| Páginas detalhadas | 921.611 bytes | 5.207.185 bytes |
| Manifesto de streaming | 8.536 bytes | 38.902 bytes |

A extensão viária é soma das geometrias exportadas, não levantamento de eixo rodoviário único. Recortes sobrepostos: não somar sua área/edifícios. Arquivos antigos foram preservados e as páginas adicionadas; o tamanho distribuído total aumenta por essa duplicação de compatibilidade. Os manifestos mantêm origem, cobertura, metadados de fonte, IDs, bounds, categoria, contagem, bytes e hashes. Não são ainda manifestos intermunicipais com vizinhança/DEM por setor.

Fontes originais: OSM/ODbL, Microsoft Global ML Building Footprints/CDLA Permissive 2.0 e Copernicus GLO-30/EGM2008, conforme metadados preservados e GEODATA. O estudo novo usa apenas os limites OSM; não acrescenta feições de jogo. O envelope administrativo de 4.939,3437 km² **não é área jogável**. Os limites finais regionais não foram selecionados.

## Validação

- Baseline: 97 testes frontend; benchmark CPU anterior em `benchmarks/phase04-baseline-spatial.txt`.
- Final: **109 testes frontend, 36 Python e build aprovados**.
- Build: chunk principal 296,49 kB; GameWorld assíncrono 3.223,95 kB (1.102,07 kB gzip). Permanece aviso de chunk >500 kB.
- Ensaio CPU separado: `benchmarks/phase04-streaming-cpu.json`. Conjunto residente no spawn da Expandida/Baixo: 7.915 edifícios, 1.782 vias, 50 páginas; 104 páginas descarregadas. Reserva aproximada de páginas 10,82 MiB, fora base/render/física. Não há medição real de RAM total/GPU.
- Navegador: inicialização, cenário/HUD/minimapa/F3/HLOD e um teleporte aéreo observados. A versão final foi recarregada e abriu novamente sem erros no console; preset original restaurado após o teste. Suspensão/limitação de frames e timeout de automação impedem aceitar as observações como benchmark controlado. Retorno durante hot reload não é evidência válida.

## Executar e reproduzir

```sh
npm install
npm run geo:streaming
npm test
npm run build
npm run dev
```

O gerador de streaming usa só a biblioteca padrão Python 3 e não consulta serviços. Dependências do pipeline completo:

```sh
python3 -m venv /tmp/vida-phase04-venv
/tmp/vida-phase04-venv/bin/pip install -r tools/geo-pipeline/requirements.txt
/tmp/vida-phase04-venv/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'
```

A instalação isolada foi necessária nesta máquina e concluída após disponibilizar rede fora do sandbox. Para benchmark, parar outras cargas e só então executar `npm run benchmark:streaming`. Não executar teste/build junto. Consulta de limites preservada no JSON; reproduzir seu cálculo: `python tools/geo-pipeline/territory_plan.py docs/benchmarks/phase04-region-probe.json docs/phase04-territory-plan.json` no ambiente geográfico.

## Arquivos deste checkpoint

Novos: `WorldStreaming.ts`, `StreamedGeoWorld.tsx`, `Hydrography.ts`, `WaterMaterial.tsx`, `MapSelection.ts`; testes `world-streaming.test.ts`, `hydrography.test.ts`, `test_streaming.py`; ferramentas `streaming.py`, `territory_plan.py`, `world-streaming.ts`; `public/maps/streaming/` (dois conjuntos); seis relatórios, `DEBUG_TOOLS.md`, plano de cobertura e três arquivos de benchmark/consulta.

Alterados: GameWorld, runtime, Player, GeoWorld, MapData, Teleport, TerritorialRaster, RasterResources, MapOverlay, DebugPanel, `build_map.py`, harness de startup, package.json e README/ROADMAP/ARCHITECTURE/GEODATA/GAME_DESIGN. Artefatos `dist/` e cache TypeScript regenerados pelo build. Os JSONs geográficos originais e benchmarks anteriores não foram reescritos.

## Retomada objetiva

Última unidade funcional: **piloto 04.1 em Matinhos**. Último marco integralmente concluído nesta execução: **nenhum**. O principal limite é a ausência de validação sustentada do novo ciclo de montagem/descarte; a automação observada tem throttling e não permite declarar estabilidade no hardware-alvo. A expansão e o oceano também permanecem trabalho de implementação, não mera validação.

1. Validar o piloto no navegador em primeiro plano: caminhar, rotacionar, trocar célula, M, voo, teleportar e retornar, falha HTTP pelo harness, StrictMode e sessão longa. Conferir colisões e estabilização de recursos; não aceitar FPS de aba suspensa.
2. Eliminar reconstruções globais de particionamento/HLOD em cada publicação; implantar preparação geométrica por frame, tetos GPU/colisores e DEM por blocos numa grade única. Revalidar 04.1 antes da grande expansão.
3. Definir corredor regional a partir do estudo OSM e dos dados de costa/DEM; implementar importação por setor, vizinhança e auditoria de bordas. Importar progressivamente as quatro regiões ausentes.
4. Fechar costa/oceano preservando ilhas, recortar terreno, validar alturas e compartilhar materiais aquáticos. Implementar horizonte, espuma/atmosfera de acordo com orçamento.
5. Integrar mapa e teleporte ao manifesto multissetor, completar F3 global/lat-lon/bytes GPU e executar toda a matriz 04.5. Atualizar os relatórios somente com evidência.

Não iniciar gameplay, veículos, embarcações, natação, NPCs, economia ou missões. Esta autorização territorial permanece anterior à texturização definitiva.

### Continuação de 14/12/2026 — checkpoint parcial

Implementado: atualização espacial incremental que preserva referências de células e geometrias inalteradas; colisores DEM em blocos com admissão limitada por frame; orçamento global de recursos; cache cancelável de DEM detalhado; corredor costeiro derivado de dados OSM originais das cinco regiões, grade DEM compartilhada de 30 m, 1.328 páginas e manifesto de 23 setores; máscaras vetoriais de oceano com ilhas e recorte de 847 blocos costeiros; destinos regionais no mapa e material aquático compartilhado. Os arquivos geográficos originais foram preservados.

Validado automaticamente: 119 testes frontend e build. A auditoria de importação registra 1.111,986 km² de corredor, 516,075 km² de máscara oceânica, 17.814 edificações e 7.497 vias em `docs/benchmarks/phase04-corridor-import.json`. Os destinos das cinco regiões foram verificados fora da máscara oceânica. Este recorte ainda requer auditoria visual e de bordas, especialmente a continuidade física entre o DEM detalhado e o panorama, e testes sustentados de navegação, descarregamento e teleporte. Nenhum marco recebe aceite integral.

Próxima unidade: executar o jogo no navegador em cada destino regional, verificar visualmente costa/ilhas e colisores, corrigir as falhas observadas e fazer a auditoria de bordas entre os 23 setores. A automação do navegador local foi recusada pela revisão automática por limite de uso; não houve captura de desempenho válida. Para verificação manual: `npm run dev`, selecionar “Litoral conectado · 5 regiões”, abrir o mapa, usar cada botão de região e F3 para teleporte, voltar a Matinhos e observar carregamento, terreno, água, minimapa e contadores F3.

### Mapa global — continuação 04.4

Atlas SVG independente do streaming 3D em três escalas, com hidrografia completa em todas elas. Ver `docs/PHASE_04_4_REPORT.md`. A ampliação geográfica além do corredor atual e aceite visual seguem pendentes.

Ajuste do mapa global: base 2D contínua de terra/mar confirmados por costa OSM e enquadramento responsivo. Ver relatório 04.4. Cobertura cartográfica: 3.815,105 km²; corredor jogável: 1.111,986 km². Validação visual ainda pendente.

A cobertura cartográfica 2D foi ampliada para um retângulo OSM de 8.839,792 km² (W−48,92/S−26,12/E−48,02/N−25,27), com detalhes regionais em páginas por viewport; o corredor físico permanece em 1.111,986 km². Ver `docs/PHASE_04_4_REPORT.md` para fonte, limites, validação e pendências visuais.

Continuidade do atlas 2D: vegetação e água generalizadas persistem em todos os níveis, com substituição seletiva por tile detalhado; ver relatório 04.4. Aceite visual de ciclos de zoom permanece pendente.

Correção do teleporte intermunicipal: prioridade temporária para DEM/páginas do destino, prontidão física limitada ao pouso, reserva transitória de orçamento, timeout por progresso e diagnósticos F3. Ver relatório 04.4. Aceite operacional em navegador permanece pendente.

### Colisões invisíveis e preferências do mapa — 14/12/2026

Foi identificado no código um bloqueio lógico de entrada quando páginas de edifícios ou DEM não estão prontas. O personagem para antes de atravessar a célula; o carregamento que falhava permanecia em estado de erro enquanto a página continuasse desejada. Páginas e blocos DEM agora repetem falhas transitórias com espera crescente e máximo de três tentativas, sem remover o limite de recursos. Isto corrige uma condição capaz de prolongar o bloqueio, mas não identifica a barreira específica relatada: faltam coordenadas e reprodução visual. Não declarar essa barreira eliminada até inspecionar um diagnóstico no local.

O F3 ganhou contornos de colliders Rapier por categoria, limites opcionais de bloco/célula/setor, controle de distância e diagnóstico copiável. O relatório contém posição, setor/célula, ID e dono do collider atingido por raio à frente, normal, bloco DEM próximo e motivo do bloqueio lógico. A visualização inicia desligada e só calcula contornos quando ativada. Terreno, edifícios e personagem têm metadados de origem. O mapa global persiste largura de zoom, orientação e camadas nas preferências existentes; ao abrir, centra na posição exata do jogador. O minimapa mantém controle separado.

Validação automática: 136 testes frontend e 36 testes Python aprovados; build reexecutado após a correção de centralização. A validação visual dos contornos, da persistência ao recarregar e da barreira original ainda está pendente. Para reproduzir: abrir F3 no local da parede, ativar “Visualizar colisões”, ligar blocos/células, apontar para a barreira e clicar “Diagnosticar obstáculo à frente”; copiar o JSON e registrar coordenadas, direção, preset e passos de chegada. Se o raio não atingir collider mas houver `streamingGate`, verificar páginas/DEM no painel; se houver hit, usar `category`, `owner` e `source` para localizar a feição. Repetir após recarregar e ao retornar à célula.

Correção do mapa na mesma data: a centralização por cidade foi removida. A tecla M abre o mapa na coordenada atual do personagem; o último zoom manual persiste. Teleporte seguido de reabertura utiliza a nova posição sem alterar o zoom. O botão de recentralização não modifica a escala. Os atalhos municipais e “Todo o corredor” seguem disponíveis como enquadramentos temporários. O teste de componente verifica abertura, escolha municipal, recentralização, zoom manual e nova abertura em outra posição.

### Panorama regional de longa distância — 14/12/2026

Causa: a câmera geográfica terminava em `visibilityDistanceMeters + 250 m` (3.050 m no preset Médio) e o DEM visual detalhado só montava blocos residentes. Ilha do Mel, Serra, costa e oceano além desse raio desapareciam mesmo quando os dados regionais já existiam.

Foi implementada uma camada 3D regional independente das páginas detalhadas, em `RegionalPanorama.tsx`. O gerador `tools/geo-pipeline/build_world_panorama.py` extrai duas grades de relevo do DEM geral Copernicus GLO-30 já importado, recortando água com as máscaras costeiras. Os números desta primeira geração foram substituídos pela correção oceânica abaixo. A camada não cria colliders, edifícios, vias, texturas nem solicita blocos DEM detalhados. A geometria da Ilha do Mel inclui relevo acima de 35 m em ambos os níveis.

O alcance de câmera do panorama é de 35/52/68/76 km para Baixo/Médio/Alto/Ultra. O alcance de detalhe, HLOD, streaming e colisões permanece limitado pelo perfil anterior. O relevo regional entra gradualmente depois de 1,4–2,4 km; a água distante fica sob a água local e sua cor tende à do céu no horizonte. A câmera geográfica usa plano próximo de 0,5 m para melhorar a precisão de profundidade. As duas geometrias são preparadas pela fila com orçamento por frame e reservadas no limite global, com liberação no descarte/StrictMode. O efeito esperado é manter massa territorial e mar presentes após o descarregamento do detalhe, especialmente entre Pontal e Ilha do Mel.

Validação: 140 testes frontend, 36 Python e build aprovados. O navegador local abriu o mundo conectado e mostrou continuidade de terra/água em voo de 500 m sobre Pontal, mas o ensaio sofreu throttling e tarefas longas; não é benchmark. Uma tentativa de girar a câmera terminou em erro interno do Chromium, de modo que a vista específica da Ilha do Mel a partir da orla não recebeu aceite. O último ajuste da preparação pelo orçamento foi validado por testes/build, sem nova captura visual. Faltam comparações sustentadas por preset e inspeção de Matinhos, Paranaguá e Guaratuba. Nenhum marco ganha aceite integral por esta observação.

Reprodução manual: `npm run dev`, escolher “Litoral conectado · 5 regiões”, abrir F3 e mapa, selecionar Pontal do Paraná e confirmar teleporte. Na orla, olhar a nordeste para Ilha do Mel; repetir no solo e em voo de 100/500 m AGL. Testar vista da baía de Paranaguá, oceano em Matinhos/Caiobá, baía de Guaratuba e voo alto. Alternar Baixo/Médio/Alto/Ultra, medir FPS/P95 somente após aquecimento em primeiro plano e verificar se o detalhe local descarrega enquanto o panorama permanece. Se houver recorte ou artefato, registrar posição, altitude, direção, preset e captura.

### Continuidade oceânica e horizonte marítimo — 14/12/2026

Causa raiz comprovada pela auditoria espacial: o panorama recortava o DEM somente com a máscara oceânica do corredor jogável (516,075 km² dentro do retângulo DEM). O atlas OSM já classificava mar em uma área muito maior. Assim, 789,630 km² de mar confirmado eram interpretados como relevo panorâmico e apareciam como grandes superfícies bege. A geometria oceânica anterior também terminava no limite do atlas, com uma faixa adicional apenas a leste. Em triângulos muito grandes dessa faixa, a distância atmosférica interpolada por vértice podia variar incorretamente entre fragmentos.

O gerador agora une a costa detalhada do corredor com a classificação oceânica do atlas, subtrai os buracos das ilhas conhecidas e recorta a malha terrestre por essa união. A área marítima classificada dentro do DEM passou a 1.305,705 km². Mantém a água local precisa com `WaterMaterial`; a superfície intermediária usa os polígonos costeiros do atlas; faixas planas de horizonte prolongam somente os intervalos de mar aberto confirmados nas bordas leste, sul e norte do atlas por 250 km. Essas faixas são representação visual extrapolada, não dados de batimetria nem expansão jogável. Área desconhecida a oeste não vira oceano automaticamente.

O shader oceânico usa a mesma cor base da água local, reduz ondas progressivamente entre 2,5 e 14 km e mistura água e céu perto do plano distante. Calcula a distância por fragmento, evitando a interpolação incorreta nos triângulos grandes. A malha fica 0,2 m abaixo da água local com deslocamento de profundidade para reduzir sobreposição. A câmera mantém alcance de 35/52/68/76 km por preset, plano próximo de 0,5 m e carregamento detalhado inalterado; a extensão geométrica de 250 km e a fusão atmosférica ocultam as bordas sem ampliar indiscriminadamente o plano distante.

O recorte final também subdivide os triângulos DEM que atravessam a costa, interpolando a elevação em cada novo vértice. Antes desse ajuste, restavam 12,321 km² de sobreposição terra/mar no nível baixo e 7,969 km² no alto; a auditoria geométrica agora mede menos de 1.000 m² em cada nível, residual de arredondamento/float32 na região inteira. A malha terrestre ocupa 13.767 vértices/16.926 triângulos/368.328 bytes em Baixo/Médio e 28.104 vértices/42.611 triângulos/848.592 bytes em Alto/Ultra. O manifesto oceânico tem 195.239 bytes e conserva a costa sem simplificação adicional. São duas geometrias e dois materiais de panorama, contabilizados no orçamento existente; não há colliders ou solicitações territoriais adicionais. Os dados originais permanecem preservados. Testes verificam mar aberto anteriormente bege, terra nas cinco regiões, relevo da Ilha do Mel, extensão marítima, integridade dos binários e sobreposição costa/oceano.

Validação final desta correção: 140 testes frontend, 37 testes Python e build aprovados. No navegador local, o teleporte Matinhos→Pontal concluiu, o voo de depuração alcançou 500 m após remover a dependência indevida de colliders no modo F3, e a vista mostrou água contínua à direita da costa. A captura antecede o último recorte exato de triângulos, que recebeu teste geométrico e build, mas não nova validação visual. A automação apresentou amostras em ~1 FPS e timeouts de comando; isso não é evidência de desempenho nem validação das 360° de câmera, dos quatro presets, das cinco altitudes ou de todas as baías. Verificar manualmente a matriz pedida no relatório 04.5 antes do aceite integral da Fase 04.

## Continuidade visual — 03.12.1 · 14/12/2026

Texturização autorizada e implementada em etapa própria do roadmap, sem encerrar os aceites pendentes deste relatório. Cobertura terrestre está no material do DEM/panorama; oceano, DEM e fontes originais preservados, HLOD e streaming mantidos. Guaratuba recebe ocupação regional generalizada, respeitando oclusão. Validação completa e benchmarks sustentados continuam pendentes. Ver [relatório 03.12.1](PHASE_03_12_1_REPORT.md).
