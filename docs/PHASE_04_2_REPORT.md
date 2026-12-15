# 04.2 — Expansão geográfica: levantamento, importação pendente

**Marco não concluído.** Nenhuma nova região foi publicada como jogável. A consulta real Overpass foi salva em `benchmarks/phase04-region-probe.json`; base OSM informada pelo serviço: `2026-12-12T21:21:21Z`. Endpoint regional já adotado pelo projeto. Licença ODbL; © OpenStreetMap contributors.

Foram identificados os municípios Matinhos (relation 297610), Guaratuba (297484), Paranaguá (297491), Pontal do Paraná (297667) e Ilha do Mel (way 10793369). O registro de distrito Pontal, admin_level=9, foi excluído do cálculo duplicado.

`tools/geo-pipeline/territory_plan.py` calcula o envelope dos limites consultados: oeste −48.9929253, sul −25.9841062, leste −48.276, norte −25.365. Área projetada do envelope: **4.939,3437 km²**, até 8.096 células de 800 m e aproximadamente 5.687.530 amostras DEM a 30 m. É uma estimativa de custo de cobertura administrativa completa, **não o limite final selecionado para o jogo**, nem área marítima/terrestre validada. Inclui grandes áreas interiores e não resolve a necessidade de contexto costeiro externo.

O resultado em `phase04-territory-plan.json` é `planning-only-not-playable`. Não foi inserido no manifesto de runtime. Publicar esse envelope com o DEM integral do piloto contrariaria a prioridade de baixo consumo. Falta escolher e justificar o corredor costeiro com polígonos de costa/terra, DEM em grade compartilhada por blocos e custos de aquisição/armazenamento.

Cobertura efetivamente disponível permanece:

| Recorte alternativo | BBOX oeste/sul/leste/norte | Área geográfica projetada |
|---|---|---:|
| Praia Central | −48.545 / −25.827 / −48.527 / −25.811 | 3,2015 km² |
| Faixa expandida | −48.575 / −25.865 / −48.505 / −25.785 | 62,2482 km² |

Não somar as áreas sobrepostas. DEM, footprints e licenças originais preservados. Não foram fabricados edifícios, municípios, costa, pontes, rios ou dados de cobertura. O pipeline original ainda restringe importação a Matinhos; remover esse limite sem a revisão da grade e auditoria de borda não constitui expansão segura.

Retomada: concluir estabilidade do 04.1, obter costa/ilhas e corredor verificável, implementar tesselação de DEM com vértices de borda comuns, estender validação de recortes e importar sequencialmente cada região. Só marcar disponível após validação, manifestação de fontes/bytes e teste de travessia. Não tratar `INITIAL_REGIONS` como prova de dados importados.

## Continuidade visual — 03.12.1 · 14/12/2026

Texturização autorizada e implementada em etapa própria do roadmap, sem encerrar os aceites pendentes deste relatório. Cobertura terrestre está no material do DEM/panorama; oceano, DEM e fontes originais preservados, HLOD e streaming mantidos. Guaratuba recebe ocupação regional generalizada, respeitando oclusão. Validação completa e benchmarks sustentados continuam pendentes. Ver [relatório 03.12.1](PHASE_03_12_1_REPORT.md).
