# 03.12.4 — Parte 01.2: segunda rodada da infraestrutura viária

Data: 16/12/2026. **Checkpoint parcial**, sem aceite integral da Parte 01. A Parte 02 de edificações não foi iniciada.

## A. Diagnóstico inicial

O ponto de partida era a Parte 01.1 com pistas diferenciadas principalmente por cor, calçadas e meios-fios visuais, marcação central inicial e geometria projetada no DEM. O relatório anterior registrava ausência de inspeção visual e benchmark; a suíte TypeScript tinha 164/166 testes aprovados por duas expectativas obsoletas de frenagem. `npm run build` passava. A cópia não tinha `.venv-geo`; os testes Python falhavam ao importar `rasterio` e `shapely`. Foram preservadas as mudanças locais da Parte 01.1.

O checkpoint visual inicial desta rodada está em [pilot-before.jpg](benchmarks/phase03-12-4-part02/pilot-before.jpg). Ele mostra a pista escura no bairro A, mas foi capturado de altura diferente das imagens A/B posteriores; não serve para quantificar uma melhoria geométrica.

## B. Auditoria geográfica e publicação segura

`tools/geo-pipeline/audit_road_osm.py` lê os snapshots Overpass locais e deduplica por ID original. Há 22.147 registros brutos de *ways* com `highway`, 12.839 IDs distintos, 9.308 ocorrências duplicadas, 514.590 nós distintos e 768 relações. Entre os *ways* distintos, 2.712 têm `surface`, 687 `lanes`, 57 `width`, 2.596 `oneway`, 463 `bridge`, 486 `layer`, 13 `tunnel`, 50 `junction`, 532 `maxspeed` e apenas 3 `sidewalk`. Os snapshots cobrem consultas sobrepostas de Guaratuba, Matinhos, Pontal do Paraná, Paranaguá, Ilha do Mel e contexto costeiro. Os nós consultados não trazem tags de travessia ou semáforo utilizáveis; sua quantidade não prova disponibilidade de topologia completa de travessias. As relações também não foram convertidas em objetos de cruzamento.

O setor publicado anteriormente continha 7.497 vias, 122.802 edifícios, 974 áreas de vegetação, 713 de água e 666 POIs. O `width` já presente em cada via era em grande parte largura calculada; `widthTag` guarda agora a tag OSM separadamente. O setor anterior tinha `surface` **não vazio** em 819 vias (a chave vazia está nas demais), sem `bridge`/`layer` publicados. O setor enriquecido tem os mesmos totais e acrescenta `osmId` em 7.497 vias, `oneway` em 1.447, `bridge` em 179, `layer` em 191, `lanes` em 140, `maxspeed` em 109, `tunnel` em 6, `junction` em 32, `sidewalk` em 2 e `widthTag` em 8. `surface` continua não vazio em 819 vias como tag explícita; as demais superfícies usadas pelo renderer são inferidas e identificadas no perfil.

A regeneração completa foi feita primeiro em `/tmp/vida-caicara-geo-preview`. Ela preservou as 7.497 vias e suas identidades/linhas centrais, mas inicialmente perdeu edifícios suplementares e, após a correção desse problema, ainda produziu páginas DEM sem `surfacePositions` presentes na publicação. Por isso, a publicação usou `enrich_road_metadata.py`: só mesclou tags nas vias, no panorama, em 444 páginas viárias e no manifesto. Comparações verificaram igualdade da origem, limites, cobertura, spawn, terreno, IDs e linhas centrais viárias, bem como das demais categorias. O setor passou de 63.687.940 para 63.874.756 bytes (+0,29%). Os hashes/tamanhos do manifesto foram conferidos para os 1.488 recursos; as 1.328 páginas DEM foram mantidas sem reescrita. A abertura do jogo com esses arquivos confirmou leitura pelo runtime. `bridge`, `layer` e `tunnel` são usados somente para distinguir nós topológicos e impedir detalhes inadequados; não geram pontes, túneis ou colisores novos.

## C. Implementações efetivas

- `SurfaceMaterials.tsx` usa asfalto granular fosco e padrões procedurais de lajotas hexagonais, blocos e concreto. O shader usa coordenadas métricas do mundo para evitar reinício do padrão nas bordas das células. Terra/cascalho usam o material natural existente. A correção da mistura de textura retirou a aparência quase preta do asfalto na inspeção do bairro A.
- `RoadProfile.ts` distingue origem OSM, substituição manual e inferência. Há um mapa explícito de overrides por ID OSM, vazio nesta entrega. Uma regra determinística e conservadora aplica hexágonos a cerca de 1/9 das vias residenciais sem tag `surface` próximas ao piloto A; é uma hipótese visual, não uma afirmação sobre a pavimentação real. Largura, faixas e calçadas mantêm sua origem registrada.
- `RoadDetails.ts` consulta apenas edifícios e água da célula de renderização, filtra por caixa espacial e omite segmentos de calçada que conflitam com footprints/água em amostras a cada 2 m. As calçadas e meios-fios continuam visuais, aderidos ao DEM e sem colisores. Em nós compartilhados confirmados, recuam 2 m.
- `RoadTopology.ts` só considera conexão quando vias de IDs OSM diferentes partilham um vértice na mesma camada, condição de ponte e condição de túnel. Um simples cruzamento geométrico não cria nó. Isso reduz calçadas sobre entroncamentos, mas ainda não cria uma superfície poligonal de cruzamento.
- `GeoWorld.tsx` agrupa malhas por célula e material, respeita LOD/preset baixo e troca a geometria detalhada pela básica pelo controle F3 sem manter ambas completas. `UrbanPilots.ts` e o F3 oferecem três destinos a 15 m acima do terreno. As alterações não modificam o DEM nem a física veicular.

## D. Arquitetura e ambiente

Arquivos novos: `RoadTopology.ts` (nós), `UrbanPilots.ts` (destinos), `audit_road_osm.py` (auditoria), `enrich_road_metadata.py` (mescla conservadora), `test_audit_road_osm.py` (deduplicação) e este relatório. Alterados nesta rodada: `RoadDetails.ts`, `RoadProfile.ts`, `GeoWorld.tsx`, `SurfaceMaterials.tsx`, `WorldDiagnostics.ts`, `DebugPanel.tsx`, `corridor_export.py`, `tests/vehicle.test.ts`, `ROADMAP.md` e os derivados viários publicados. O contrato/exportadores da Parte 01.1 foi preservado. `corridor_export.py` corrige um `osmId` que referenciava uma variável inexistente e preserva os edifícios suplementares do setor conectado.

O ambiente reproduzível foi criado com `python3 -m venv .venv-geo` e `.venv-geo/bin/python -m pip install -r tools/geo-pipeline/requirements.txt`. `.venv-geo/` está no `.gitignore`. Não houve instalação global. Para repetir a auditoria: `.venv-geo/bin/python tools/geo-pipeline/audit_road_osm.py --help`; para a mescla, consulte `enrich_road_metadata.py --help`. A execução completa de exportação deve usar saída experimental e passar pela comparação descrita acima antes de qualquer publicação.

## E. Comparação visual e pontos permanentes

Imagens: [bairro A básico](benchmarks/phase03-12-4-part02/pilot-basic.jpg) e [bairro A detalhado](benchmarks/phase03-12-4-part02/pilot-detailed.jpg), no mesmo ponto/câmera com o toggle F3; [avenida B detalhada](benchmarks/phase03-12-4-part02/avenue-detailed.jpg); [transição C detalhada](benchmarks/phase03-12-4-part02/transition-detailed.jpg). As capturas têm 1280×720, DPR 1, qualidade média, navegador Chromium integrado e painel F3 visível. O painel cobre parte da imagem. Não há pares antes/depois para B e C nem vistas de condução ou nível da rua. As imagens comprovam diferença visual de pista/calçada em A e a leitura em B/C, mas não fecham todos os critérios de composição urbana.

| Piloto | Lat / lon | X / Z do jogo | Finalidade |
|---|---|---:|---|
| A — Rua Benvenuto Gussi | -25.81897165, -48.53802313 | 716,65 / -874,48 | Rua residencial, calçada, pavimento |
| B — Av. Juscelino Kubitschek | -25.822151, -48.540357 | 475,6 / -528,6 | Avenida urbana |
| C — Av. Atlântica, praia | -25.832528, -48.536758 | 815 / 628 | Transição urbana e costeira |

As coordenadas foram convertidas para EPSG:31982 e conferidas visualmente contra as linhas centrais do setor. O F3 reposiciona a 15 m acima do terreno; a orientação de câmera não é travada pelo preset. Para comparações futuras, manter 1280×720, DPR 1, qualidade média, mesmo navegador e orientação manual idêntica após cada teleporte. A captura A/B usa a mesma orientação porque só o toggle mudou.

## F. Benchmark

A captura integrada do F3 usa três repetições, com 5 s de aquecimento e 10 s de coleta em cada uma, personagem parado em A, qualidade média, 1280×720, DPR 1, Chromium integrado, mesmo hardware e câmera. O painel amostra em janelas de baixa frequência, e a sessão de navegador oscilou fortemente durante streaming e testes. Resultados de desempenho nesta sessão são **indicativos**, não uma aprovação de FPS. O painel mostra tempo acumulado de construção de vias de 15.373 ms para 287 construções durante o streaming; isso é um sinal de custo que exige profiling. Não há benchmark válido para caminhada, veículo, rotação, deslocamento rápido ou travessia de células, nem medição comparável de memória/carregamento.

| Métrica em A, parado | Básico | Detalhado | Interpretação |
|---|---:|---:|---|
| FPS médio das 3 repetições | Inválido: 13/10/10 de 20 amostras | 49,7 (46,2–54,2 entre repetições) | Não há variação A/B confiável |
| Frame time médio / P95 | Inválido | 31,4 / 59,6 ms | Não corresponde diretamente a 1/FPS por agregação do painel |
| Draw calls / triângulos | 169 / 185.566 (instantâneo) | 176 / 254.346 (instantâneo) | Mesmo ponto, mudança visual; não mede FPS |
| FPS mínimo, P99, memória, carregamento | Não medidos | Não medidos | Sem comparação válida |

Procedimento local para completar o aceite: `npm run dev`, abrir 1280×720, qualidade média e DPR 1; F3 → piloto A/B/C; aguardar páginas e DEM carregarem; manter a mesma câmera; alternar “Infraestrutura viária detalhada”; em cada estado, iniciar “Captura A/B · 3 repetições” e guardar o painel. Repetir parado, caminhando, dirigindo, com giro de 360°, deslocamento rápido e cruzamento de célula. Registrar navegador, GPU/CPU e tempo de carregamento. A medição acima não substitui esses ensaios.

## G. Testes e validação

- `npm test -- --reporter=dot --maxWorkers=2`: **169/169**, 31 arquivos, após a edição final.
- `.venv-geo/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'`: **42/42**. Há um aviso de depreciação preexistente de Shapely.
- `npm run build`: **passou**; Vite adverte sobre chunk de `GameWorld` maior que 500 kB.
- Validação de publicação: 1.488 recursos do manifesto com tamanho e SHA-256 corretos; 1.328 páginas DEM mantidas; contagens e identidades geográficas iguais; jogo abriu e renderizou as três regiões no Chromium integrado.
- Teste manual de condução, colisões de calçada em todo o território, celular e desempenho em GPU independente: **não realizados**.

## H. Física veicular

Nenhum parâmetro ou arquivo de física do veículo foi alterado. O tuning aprovado permanece `serviceBrake=260` e `handBrake=110`. As duas expectativas 950/340 em `tests/vehicle.test.ts` foram atualizadas para comparar com `DEFAULT_VEHICLE_TUNING`; os testes não foram removidos. Essa atualização corrige a divergência do teste em relação à configuração vigente, sem alterar aceleração, direção, deriva, suspensão ou frenagem executada.

## I. Pendências e riscos

Ainda faltam polígonos de cruzamentos/rotatórias e junções de larguras diferentes; linhas laterais, múltiplas faixas, faixas de pedestres e retenção; canteiros e acostamentos comprovados; solo urbano menos uniforme; variações completas de calçada e meio-fio. A consulta de conflitos usa apenas feições atribuídas à mesma célula, então não garante recorte nas bordas nem contra outra via/trilha. O recuo em nós depende de vértices coincidentes e pode falhar em fragmentos de células. Hexágonos inferidos precisam de revisão com evidência local. As tags OSM de travessia/semáforo não foram recuperadas como nós utilizáveis. O streaming mostrou travamentos no navegador integrado; a construção viária merece profiling e otimização antes de ampliar a geometria. Os presets de F3 oferecem toggle geral, mas faltam controles individuais e modos diagnósticos solicitados. O preset C chegou a informar teleporte concluído com páginas/DEM ainda em carregamento; requer verificação do estado de conclusão.

## J. Recomendação

**Não declarar a Parte 01 consolidada nem iniciar automaticamente a Parte 02.** O avanço visual da pista e a recuperação segura das tags são reais, mas faltam junções geométricas, desempenho controlado e inspeção em condução. Priorizar esses pontos e uma comparação reproduzível em A/B/C; então reavaliar a passagem para arquitetura procedural das edificações.
