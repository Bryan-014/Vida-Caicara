# 04.3 — Hidrografia: interfaces e visual inicial, oceano pendente

**Marco não concluído.** `Hydrography.ts` centraliza classificação, ponto em polígono com exclusão de ilhas/anéis interiores e consulta de superfície. Fora da cobertura é `unknown`; ausência de polígono aquático é `land-or-unmapped-water`, não prova de terra. DEM baixo não inunda áreas automaticamente. Teleporte e streaming consultam a mesma classificação.

`WaterMaterial.tsx` introduz animação estilizada opaca em uma passagem, sem reflexos de câmera, transparência pesada ou subdivisão adicional. Baixo tem bandas discretas; Média/Alta aumentam variação; Ultra acrescenta brilho aproximado. **Espuma costeira, profundidade visual, reflexão ambiental e integração completa com atmosfera ainda não implementadas.** Materiais são descartados, mas ainda não há pool compartilhado de todos os materiais aquáticos.

Lagos/lagoas sem cota usam mediana das amostras DEM da borda como nível visual estimado. Rios/águas de tipo desconhecido seguem o DEM comum nos vértices. Cota explícita prevalece. Não há batimetria. Continuidade hidrográfica entre municípios e qualidade da superfície em rios extensos não foram validadas.

O pipeline passa a preservar o subtipo `waterway` e registrar `widthMeters`/`widthSource` para buffers de futuras importações; largura ausente ou inválida usa quatro metros, identificados como estimativa visual. Os JSONs originais não foram reimportados: seus `waterway` históricos continuam desconhecidos, sem reclassificação inventada.

Dados atuais: Praia, nove `waterway`; Expandida, 90 `waterway`, um `pond`, um `river`. **Zero polígonos oceânicos nos arquivos publicados.** O código `coastal.py` preexistia; sua existência não prova costa importada nem oceano funcional. Não foi inserido plano oceânico sobre ruas/edifícios.

O mapa SVG usa preenchimento even-odd para preservar buracos/ilhas. Movimento terrestre bloqueia água mapeada; voo continua permitido. Sem costa completa, essa proteção não identifica oceano ausente dos dados. Natação, barcos, pesca e mergulho não foram implementados.

Retomada: fechar polígonos oceânicos geográficos com contexto suficiente, validar ilhas/baías, recortar terreno visual, compartilhar materiais, ajustar o datum marinho EGM2008 de forma explícita e testar horizonte/continuidade/presets. Não usar somente altitude como máscara.

## Continuidade visual — 03.12.1 · 14/12/2026

Texturização autorizada e implementada em etapa própria do roadmap, sem encerrar os aceites pendentes deste relatório. Cobertura terrestre está no material do DEM/panorama; oceano, DEM e fontes originais preservados, HLOD e streaming mantidos. Guaratuba recebe ocupação regional generalizada, respeitando oclusão. Validação completa e benchmarks sustentados continuam pendentes. Ver [relatório 03.12.1](PHASE_03_12_1_REPORT.md).
