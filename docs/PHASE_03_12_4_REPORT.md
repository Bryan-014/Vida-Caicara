# 03.12.4 — Evolução visual, Parte 01: checkpoint parcial

Data: 16/12/2026. Esta entrega é parcial; os critérios de aceite da Parte 01 ainda não foram atingidos.

## A. Diagnóstico inicial

As vias eram ribbons únicos agrupados por cor e projetados sobre o DEM, com largura e cor definidas por `roadDisplayStyle`. Não havia calçada, meio-fio nem sinalização horizontal em 3D. O terreno já usa cobertura raster geográfica. A física do veículo e os colisores do DEM estavam independentes da malha visual das vias.

## B. Auditoria geográfica

Fonte: snapshots Overpass locais `cache/corridor/*.json`, com elementos sobrepostos entre consultas; 22.147 registros brutos de *ways* com `highway`, sem deduplicação. Contagens de tags presentes: `surface` 3.895, `lanes` 846, `width` 65, `oneway` 4.394, `sidewalk` 6, `sidewalk:left` 3, `sidewalk:right` 4, `maxspeed` 656, `bridge` 721, `layer` 759, `tunnel` 19, `junction` 84, `crossing` 2, `lit` 272, `name` 12.596, `service` 689, `cycleway` 101, `shoulder` 206, `smoothness` 193 e `turn:lanes` 39. Essas contagens não indicam quantidade de vias distintas nem disponibilidade em cada setor.

No setor publicado `litoral-conectado.json`, há 7.497 vias. `highway` consta em 7.497, `surface` em 819 e `name` em 4.495. `width` consta em 7.497, mas é em grande parte um valor inferido pelo exportador, não a tag OSM original. Todos os demais atributos listados acima estão ausentes nesse arquivo; `bridge` e `layer` continuam em zero. O pipeline já preservava `bridge`/`layer` quando presentes na fonte, mas os derivados publicados são anteriores a essa correção. Esta alteração amplia o contrato e os dois exportadores para guardar as tags de calçada, serviço, ciclovia, acostamento, qualidade, conversão, cruzamento, iluminação, velocidade e largura OSM original. Nenhum setor foi regenerado; as novas tags não aparecem ainda no jogo publicado.

Regras inferidas: largura publicada limitada a 1–30 m, pistas padrão de duas faixas em vias maiores e uma nas demais, asfalto em vias motorizadas sem `surface`, caminhos naturais em trilhas e calçadas visuais em vias urbanas pavimentadas compatíveis. A classificação registra `osm` ou `inferred` para superfície, faixas e calçadas. Nenhuma ponte ou túnel foi inferido por interseção geométrica.

## C. Implementação

`RoadProfile.ts` centraliza classes, superfície, largura, faixas e calçadas. `RoadDetails.ts` gera malhas agrupáveis de pista, calçadas visuais, meios-fios e linhas centrais tracejadas apenas em vias maiores. O renderer mantém agrupamento por célula e cor, espaçamento de malha por LOD e descarte de geometria. Detalhes só são gerados no LOD próximo; em qualidade baixa os meios-fios são omitidos. Calçadas e marcações acompanham o DEM com deslocamentos verticais, sem novos colisores. A física veicular não foi alterada.

As pavimentações se distinguem por cores e acabamentos existentes, mas ainda faltam padrões de bloco/hexágono, granularidade apropriada e transições de material. A tag hexagonal explícita tem classe preparada; os dados publicados não a fornecem.

## D. Arquitetura

Criados: `src/core/world/RoadProfile.ts` (regras e origem), `RoadDetails.ts` (geração geométrica) e `tests/road-profile.test.ts`. Alterados: `MapData.ts` (contrato), `GeoWorld.tsx` (integração celular e LOD), `build_map.py` e `corridor_export.py` (preservação futura de tags), `ROADMAP.md`. Nenhuma API de física ou parâmetro de veículo mudou.

## E. Comparação visual

Não foram capturadas imagens antes/depois nem realizada inspeção visual confiável na região da Rua Benvenuto Gussi ou em outros setores. A coordenada aproximada fornecida ainda não foi verificada contra a malha viária. A evolução visual perceptível permanece sem comprovação. O F3 continua permitindo teleporte por X/Z pelo mapa, mas não recebeu um preset para essa rua.

## F. Benchmark

| Medida | Antes | Depois | Conclusão |
|---|---:|---:|---|
| FPS, mínimo, frame time e percentis | Não medido nesta sessão | Não medido | Sem comparação válida |
| Draw calls, triângulos e objetos | Não medido | Não medido | Sem comparação válida |
| Memória, carregamento e geração celular | Não medido | Não medido | Sem comparação válida |

Foi executado `npm run benchmark:materials` antes da edição, mas ele mede apenas criação CPU de texturas terrestres e não serve como baseline viário ou de FPS. Nenhum ganho de desempenho é declarado. É necessária uma comparação sustentada no mesmo setor, teleporte, câmera, resolução e preset, a pé e dirigindo.

## G. Validação

`npm run build` passou após as alterações. `npm test` terminou com 164/166 testes aprovados; os três novos testes viários passaram. As duas falhas em `tests/vehicle.test.ts` esperam frenagens 950/340, mas a implementação atual retorna 260/110; o código veicular não foi modificado nesta fase. A suíte Python com `python3` não pôde importar `rasterio` e `shapely`; o `.venv-geo` citado em relatórios antigos não está disponível nesta cópia. Não houve teste manual do veículo ou validação visual nesta sessão.

## H. Pendências

Faltam geometria topológica de cruzamentos, cortes de calçada em acessos, validação contra edifícios/água e fronteiras de células, faixas de pedestres, linhas de retenção, múltiplas faixas, canteiros, pavimento hexagonal texturizado, composição adicional do solo urbano, alternância no F3 e benchmark. Calçadas são somente visuais; podem atravessar footprints próximos porque ainda não há implantação por lotes. As tags novas exigem regeneração e auditoria dos derivados antes de orientar pontes, túneis ou vias em níveis diferentes. Não publicar travessias elevadas sem validação de acesso e colisão.

## I. Próxima etapa

Fazer uma segunda rodada da Parte 01 antes de iniciar a arquitetura procedural das edificações. Prioridades: validar visualmente Matinhos e dois outros setores, resolver conflitos com edifícios/água e cruzamentos, texturizar pavimentos, medir desempenho e corrigir as expectativas obsoletas dos testes veiculares com uma decisão explícita sobre o tuning aprovado.
