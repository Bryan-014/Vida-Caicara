## Cobertura terrestre 03.12.1 — 14/12/2026

`surface_cover.py` gera `public/maps/surfaces` offline a partir de páginas territoriais e vegetação do atlas existentes. Manifestos preservam EPSG:31982, origem, bounds e hashes; imagens usam norte no topo. Polígonos OSM e footprints Microsoft não foram alterados. Buffer urbano de 12 m, restinga por scrub, vegetação úmida e areia molhada são aproximações visuais documentadas, sem novas fontes ou imagens proprietárias. O raster urbano foi regenerado sem cobertura vegetal duplicada. [Reprodução, licenças e precisão](PHASE_03_12_1_REPORT.md).

## Retomada 14/12/2026

A consolidação do roadmap 1.3 e do HLOD não altera cobertura nem fontes geográficas. Feições permanecem imutáveis e uma recarga cria nova identidade de versão para invalidar recursos visuais. Os limites administrativos continuam apenas estudo; não foram importados municípios adicionais nem alterados JSONs de origem. [Estado atual](PHASE_04_REPORT.md).

# Atualização Fase 04 — publicação por categoria

`npm run geo:streaming` gera `public/maps/streaming/<id>/manifest.json`, `base.json` e páginas de feições a partir dos JSONs reais existentes. Python padrão basta. Origem EPSG:31982, DEM, IDs, anéis, água e metadados são preservados; teste round-trip comprova ausência de feições perdidas/duplicadas. O manifesto registra bytes/hashes, bounds completos e categoria. Nenhum serviço é necessário durante jogo além dos arquivos locais da aplicação.

Consulta OSM dos limites das cinco regiões: `docs/benchmarks/phase04-region-probe.json`; cálculo em `tools/geo-pipeline/territory_plan.py`. Envelope administrativo 4.939,3437 km² é planejamento e NÃO cobertura jogável. Cobertura real máxima permanece o recorte expandido de 62,2482 km², sobreposto à Praia. [Levantamento e pendências](PHASE_04_2_REPORT.md).

O exportador futuro preserva subtipo de água e distingue largura OSM de buffer estimado de 4 m. Dados históricos `waterway` não foram reclassificados. Não há polígono oceânico publicado nem batimetria. [Hidrografia](PHASE_04_3_REPORT.md). Metadados/licenças abaixo permanecem aplicáveis.

# Dados geográficos de Matinhos

## Recorte e formato

O primeiro setor planejado é o centro urbano junto à Praia Central de Matinhos (Paraná), delimitado por longitude/latitude, na ordem aceita pelo OSMnx 2.x: oeste `-48.545`, sul `-25.827`, leste `-48.527`, norte `-25.811`. O OSMnx instalado e verificado é 2.0.6; ambas as consultas (`graph_from_bbox` e `features_from_bbox`) recebem `(west, south, east, north)`. A projeção em SIRGAS 2000 / UTM 22S (`EPSG:31982`) mede 3.201.511,7 m² (3,2015 km²), com extensão aproximada de 1.838,4 × 1.806,7 m. O canto sudoeste projetado continua sendo a origem local. As coordenadas do jogo são metros relativos à origem; no Three.js, leste vira `x` e norte vira `-z`, mantendo 1 unidade = 1 metro.

O arquivo de setor é `public/maps/sectors/matinhos-praia-central.json`. Ele contém vias, edifícios, áreas verdes, água, POIs, dimensões, origem, spawn e proveniência. Como a projeção do retângulo geográfico forma um quadrilátero ligeiramente inclinado em UTM, os limites locais também registram mínimo/máximo de leste e norte; o norte local mínimo pode ser negativo com a origem fixa no canto sudoeste. O spawn é selecionado entre nós reais dentro do polígono e exclui pontos dentro dos footprints de edificações. Alturas ausentes usam 6 m; `building:levels` usa 3 m por pavimento; alturas explícitas são preservadas e limitadas a 2,5–60 m. Canais e rios mapeados somente como linhas recebem superfície derivada com largura OSM ou estimativa padrão de 4 m; geometria poligonal mapeada é preservada.

`public/maps/manifest.json` registra os setores disponíveis em um referencial projetado comum: origem global UTM, limites projetados absolutos, origem de cada setor, camadas, fontes/licenças, referência de elevação, data de geração e vizinhos. `sectorWorldOffset` converte a diferença entre a origem projetada de um setor e a origem global em X/Z do Three.js. Praia Central usa sua origem já publicada, resultando em deslocamento `[0, 0]`; sua posição existente não muda. O contrato e a função de adjacência estão preparados e testados, mas o runtime continua carregando somente o setor atual; ainda não há streaming nem costuras de DEM multi-setor validadas.

## Geração

Requer Python 3.10+ e acesso ao Overpass API e ao bucket público Copernicus na primeira geração. O ambiente `.venv-geo` usa OSMnx 2.0.6 e as dependências de `requirements.txt` (incluindo Rasterio). Da raiz do projeto:

```sh
python3 -m venv .venv-geo
. .venv-geo/bin/activate
python -m pip install -r tools/geo-pipeline/requirements.txt
python tools/geo-pipeline/build_map.py
python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'
```

Para ignorar respostas armazenadas e consultar fontes Overpass novamente, use `python tools/geo-pipeline/build_map.py --refresh-osm`. `--offline` e `--refresh-osm` são mutuamente exclusivos.

As consultas validam ordem, região e área antes da primeira chamada. Para erros HTTP temporários e falhas de conexão/timeout/DNS, há tentativas limitadas e backoff exponencial; OSMnx 2.0.6 é interceptado antes de sua repetição interna. O pipeline tenta o endpoint regional sul-americano OVP Dresel, seguido por `overpass-api.de` e `overpass.private.coffee`; timeout por consulta é 180 s. `--offline` limita a geração a respostas já no cache OSMnx e pula a busca de contexto costeiro.

Para gerar em outro caminho, passe `--output /caminho/arquivo.json`. As consultas são armazenadas no cache padrão OSMnx; `metadata.retrievedAt` registra o horário de geração e não constitui timestamp do snapshot OSM quando a resposta veio do cache. O script registra contagens e tamanho no log. Não há arquivo de dados sintético de reserva nem fallback por extrato regional implementado.

Para suplementar o setor publicado com tiles já obtidos do Microsoft Global ML Building Footprints, use uma opção por arquivo (a edição e os hashes aprovados ficam registrados no próprio JSON):

```sh
python tools/geo-pipeline/supplement_buildings.py \
  --microsoft-footprints cache/sources/microsoft/2026-11-12/Brazil-210311212.csv.gz \
  --microsoft-footprints cache/sources/microsoft/2026-11-12/Brazil-210311230.csv.gz
```

O utilitário mantém OSM prioritário, deduplica quando a interseção cobre pelo menos 50% da menor geometria, aceita confidence >= 0,8 e footprints >= 8 m², registra filtros/reparos/descartes e valida o setor antes de gravar. É idempotente para os mesmos tiles. Não atualiza vias OSM nem amplia o recorte.

No jogo, abra **Configurações → Ambiente** e escolha **Matinhos · Praia Central (OSM)** ou **Matinhos · Faixa urbana expandida**. Se o setor ainda não tiver sido gerado, o carregador mostra o erro HTTP em cena; o demo continua disponível ao selecionar **Demonstração costeira**.

## Fonte, licença e estado do extrato

Fonte prevista: OpenStreetMap via OSMnx e Overpass API. Dados OSM © OpenStreetMap contributors, licenciados sob ODbL 1.0. Exiba atribuição quando distribuir ou publicar o setor; consulte [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright). A redistribuição de bases derivadas pode gerar obrigações ODbL; avaliar o uso pretendido antes de publicar.

Em 12/12/2026, a exportação OSM de base usou respostas reais do cache local: 605 vias físicas, 32 edifícios OSM, 11 áreas verdes, 9 geometrias de água e 71 POIs. A tentativa live anterior não atualizou o cache; as vias e demais camadas continuam nesse snapshot. Os arcos reversos bidirecionais com geometria física idêntica são consolidados; vias unidirecionais e geometrias distintas são preservadas. A geometria projetada do setor recorta todas as camadas e a validação local aceita tolerância de 2 cm.

O renderer trata vias principais, ruas locais e trilhas com larguras e cores distintas. A tag OSM `surface` é exportada quando existir e altera a simbologia tanto no mundo 3D quanto no SVG. Polígonos `beach` recebem cor de areia; áreas verdes adequadas podem receber árvores low-poly esparsas instanciadas, com pontos filtrados contra edificações, vias e água. Edifícios preservam `buildingType` e `levels`: a classificação visual usa os tipos conhecidos e mantém `yes`/ausentes como genéricos; não infere andares ausentes. Telhados de duas águas são aplicados somente a tipos residenciais com footprints compactos.

O pipeline consulta `natural=coastline` separadamente como linha dirigida, nunca como polígono por si só. A convenção OSM coloca terra à esquerda e água à direita do sentido da via ([documentação do tag `natural=coastline`](https://wiki.openstreetmap.org/wiki/Tag:natural%3Dcoastline)). Para formar oceano, intersecta as linhas com o limite projetado, polygoniza junto à borda do setor e aceita apenas as faces do lado da água contidas no limite. Testes cobrem linhas abertas que atravessam o recorte, inversão do sentido e recorte nas bordas. O cache OSM disponível tem duas vias costeiras conectadas, mas a geometria termina dentro do setor antes de fechar uma face contra o limite; a etapa retorna zero polígonos oceânicos. Assim, o setor exportado atual continua sem oceano até uma extração conter linha costeira suficiente. As nove geometrias de água do JSON atual são `waterway`.

## Elevação e terreno

O pipeline baixa uma vez e reutiliza em `cache/dem/` o tile público Copernicus DEM GLO-30 `Copernicus_DSM_COG_10_S26_00_W049_00_DEM.tif`, recorta/reprojeta para EPSG:31982 e amostra uma grade de aproximadamente 30 m (63 × 62 no setor atual, 3.906 valores). O JSON declara fonte, URL, resolução, modelo e datum vertical EGM2008; as amostras vão de 0 a 138 m. O produto é um DSM que pode registrar telhados e copas, não um modelo de solo nu. Para reduzir esse efeito, a base de cada edifício usa a mediana de amostras próximas ao footprint. A malha do terreno e o collider Rapier usam os mesmos vértices e índices. A superfície visual das vias é recortada nas facetas triangulares do mesmo DEM. O arquivo raster original não é necessário no pacote do jogo, que carrega a grade compacta pelo JSON.

Fontes e condições: [Copernicus DEM GLO-30 no AWS Open Data Registry](https://registry.opendata.aws/copernicus-dem/), [README do bucket](https://copernicus-dem-30m.s3.amazonaws.com/readme.html) e [descrição oficial da coleção Copernicus](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM). É o produto GLO-30 público, release 2021, com resolução de 30 m e altura referida ao EGM2008. A fonte informa ausência de tiles sobre oceano; o DEM usa 0 m onde há superfície oceânica, mas isso não cria uma geometria de água no jogo.

## Vias sobre o terreno

A falha vinha de gerar um quadrilátero por segmento OSM, às vezes dezenas ou centenas de metros, e calcular Y só nos quatro cantos. Essa faixa não acompanhava as facetas intermediárias do DEM. Além disso, o renderer amostrava a superfície bilinear, enquanto o collider trimesh representa triângulos. Uma verificação das malhas antigas encontrou terreno até 2,92 m acima da via em segmentos longos.

O renderer agora subdivide as linhas centrais em trechos de até 2 m, resolve uma seção miter contínua nas curvas e subdivide a largura. Cada célula da faixa é recortada contra as facetas triangulares do DEM e triangulada dentro da faceta correspondente. Seus vértices usam o mesmo interpolador piecewise planar e ficam 0,10 m acima do collider de terreno. Não há collider de via separado: o collider estático do terreno fornece suporte contínuo e evita duplicar superfícies de colisão. Os testes percorreram os triângulos gerados pela rede atual e confirmaram que a faixa permanece acima do terreno. A subdivisão melhora a conformidade da malha, não a resolução/precisão do DEM de 30 m. Não foi incorporada fonte altimétrica mais detalhada.

## Auditoria de ocupação, vias e costa

A consulta usa `ox.features.features_from_bbox(..., {"building": True, ...})`, sem filtros por nome, POI ou categoria comercial. O OSMnx documenta que `True` busca todos os valores do tag e que features incluem nodes, ways e relações do tipo multipolygon/boundary ([documentação de `features_from_bbox`](https://osmnx.readthedocs.io/en/stable/user-reference.html#osmnx.features.features_from_bbox)). O cache raw tinha 32 elementos `way` com `building=*`; não havia relação com esse tag. A auditoria exportou todos os 32: 0 fora do setor, 0 sem geometria poligonal e 0 geometrias inválidas reparadas. O JSON registra contagens e tipos de elemento em `metadata.buildingAudit`. Multipolígonos são divididos em partes com IDs estáveis e os anéis internos/pátios são preservados; os 32 footprints atuais são geometricamente únicos.

Tipos OSM exportados: `yes` (13), `school` (7), `pharmacy` (7), `commercial` (2), `hotel` (1), `stadium` (1) e `house` (1). Nenhum tem `name`; 30 não informam `height` nem `building:levels`, enquanto dois têm níveis explícitos. Os demais recebem altura visual padrão de 6 m, identificada como `visual-default`. Os 32 footprints OSM mantêm seus IDs e tags.

Como fonte complementar foi integrada a edição 2026-11-12 do [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), sob licença [CDLA Permissive 2.0](https://github.com/microsoft/GlobalMLBuildingFootprints/blob/main/LICENSE). Os dois tiles que cruzam o setor (`210311212` e `210311230`) continham 832.333 feições no total; 2.547 intersectaram o limite projetado. Foram filtrados 7 por confiança < 0,8 e 13 por área < 8 m², reparadas 28 geometrias, removidas 29 duplicações contra OSM (interseção >= 50% da menor área) e descartado 1 resíduo inválido após arredondamento local. Foram exportados 2.500 footprints, totalizando 2.532 construções no JSON. O dataset não fornece IDs originais, classes de uso nem alturas medidas nestes tiles: IDs `microsoft-gml:*` são hashes derivados da geometria; confidence e source são preservados; o tipo fica desconhecido e 6 m é uma estimativa visual (`heightSource: visual-default`). Edifícios Microsoft não recebem fachadas residenciais ou telhados tipados.

Hashes SHA-256 dos arquivos comprimidos: `Brazil-210311212.csv.gz` — `92068b5251d8cdf56ab5b9d216d69c266c9d8454c27a8c2fa5c5473ecf2d564d`; `Brazil-210311230.csv.gz` — `ac5a37576c8f1d09b7f33e0f385b863faf1009bbda6380c8e19fd91f0b953767`. O JSON registra hashes, contagens, filtros e licenças em `metadata.supplementalBuildingSources`.

Foi encontrada uma fonte pública estadual complementar: a camada [Matinhos 2021_08 – Linha do Paraná Interativo](https://paranainterativo.pr.gov.br/interativo2/rest/services/Base_Cartografica/Base_Cartografica_Municipal/MapServer/2374) está em EPSG:31982 e é publicada como `esriGeometryPolyline`. Uma consulta espacial ao recorte encontrou 131 feições CAD cuja coluna `Layer` contém “Edifica”; isso não equivale a 131 footprints, pois são linhas de desenho e podem incluir contornos/elementos incompletos. O serviço não informa licença de reutilização explícita (`copyrightText` vazio na camada). Não importei esses dados para o jogo sem comprovar licença e sem reconstruir/validar polígonos. O setor continua usando apenas OSM/ODbL; a camada estadual é uma alternativa a investigar com a fonte antes de redistribuir.

Nenhuma das 605 vias na resposta atual tem a tag `surface`, então o renderer usa a aparência padrão da classe viária. Quando existentes, o pipeline preserva `surface`, `lanes`, `maxspeed`, `highway`, `name` e `oneway`. Calçadas não são inferidas como dados OSM.

A consulta `natural=coastline` usa uma área de contexto maior, mas exporta apenas dentro do setor original. Nesta geração, as linhas não formaram uma face oceânica válida e o JSON permanece sem oceano. As nove geometrias `waterway` são as únicas superfícies de água exportadas. Nenhum polígono marítimo sintético é criado. A convenção OSM é terra à esquerda e água à direita ([tag `natural=coastline`](https://wiki.openstreetmap.org/wiki/Tag:natural%3Dcoastline)). Rios mapeados como linhas viram faixas com a largura OSM ou uma estimativa documentada de 4 m; polígonos de água usam altitude de referência 0 m, uma aproximação por falta de níveis OSM.

As feições que cruzam as bordas são recortadas contra o polígono projetado original, preservando a parte interna e IDs derivados dos IDs globais OSM. A expansão futura deve manter referência projetada coerente, testar vértices compartilhados da grade e deduplicar feições nas bordas para evitar costuras. Não há streaming nem ampliação do setor nesta fase. Minimap e mapa SVG continuam usando o mesmo JSON, com X=leste e Z=−norte no Three.js.

## Resultado atualizado

O arquivo `public/maps/sectors/matinhos-praia-central.json` mantém a área projetada de 3,2015 km² e agora contém 605 vias, 2.532 edificações (32 OSM + 2.500 Microsoft), 11 áreas verdes, 9 águas e 71 POIs. A rede viária e outras camadas continuam baseadas no cache OSM local e não confirmam atualização live do Overpass. O oceano continua pendente de linhas costeiras conectadas suficientes e é explicitamente omitido.

## Setor publicado: Faixa Urbana Expandida

A opção **Matinhos · Faixa Urbana Expandida** usa o recorte oeste `-48.575`, sul `-25.865`, leste `-48.505`, norte `-25.785`. Em EPSG:31982, o polígono mede 62,2482 km² e aproximadamente 7.185,7 × 8.995,8 m; são 19,44 vezes a área do setor Praia Central. O recorte cobre uma faixa urbana costeira muito mais ampla de Matinhos. Não atribuí nomes a bairros porque os limites administrativos/bairros não foram obtidos de uma fonte vetorial verificável para esta auditoria.

Ambos os JSON usam origem projetada `[746096.464, 7141176.729]`, mantida do setor Praia Central. Assim, `x = leste - origemLeste`, `z = -(norte - origemNorte)`, e 1 m continua sendo 1 unidade do jogo. O novo setor não move a cena antiga. A grade do Copernicus cobre o recorte expandido sem nodata, com 241 × 301 amostras (~30 m), valores de 0 a 449,2 m e datum vertical EGM2008. Por ser DSM, inclui potencialmente copas e telhados.

O extrato OSM foi consultado ao vivo no endpoint regional sul-americano `https://ovp.dresel.systems/api-sa`, com snapshot `2026-12-10T21:21:06Z` (Overpass API 0.7.62.11). O OSMnx instalado é 2.0.6; funções com bounding box recebem `(west, south, east, north)`. Para reproduzir, rode:

```sh
python tools/geo-pipeline/build_map.py \
  --output public/maps/sectors/matinhos-urbano-expandido.json \
  --bbox -48.575 -25.865 -48.505 -25.785 \
  --sector-id matinhos-urbano-expandido \
  --microsoft-footprints cache/sources/microsoft/2026-11-12/Brazil-210311212.csv.gz \
  --microsoft-footprints cache/sources/microsoft/2026-11-12/Brazil-210311213.csv.gz \
  --microsoft-footprints cache/sources/microsoft/2026-11-12/Brazil-210311230.csv.gz \
  --microsoft-footprints cache/sources/microsoft/2026-11-12/Brazil-210311231.csv.gz
```

O pipeline limita a área ampliada a 70 km² e valida a área projetada antes das consultas; não aumenta os limites de área do Overpass. O endpoint sul-americano consta na relação comunitária de [instâncias Overpass](https://wiki.openstreetmap.org/wiki/OSM_Server_Side_Script); respeite a capacidade compartilhada e User-Agent identificável. Para erros temporários há tentativas limitadas e backoff exponencial. `--offline` só funciona se respostas correspondentes estiverem no cache OSMnx local.

O recorte exporta 2.914 vias, 344 edifícios OSM mais 14.683 Microsoft, 128 áreas verdes, 92 elementos de água e 172 POIs. Os footprints Microsoft vêm de quatro tiles da edição 2026-11-12, licença CDLA Permissive 2.0, filtrados por confidence >= 0,8 e área >= 8 m². OSM é prioritário: 279 possíveis duplicatas com OSM foram removidas usando interseção >= 50% da menor geometria. Os campos `building:levels`, `height`, uso e nome só existem quando a fonte OSM os fornece; Microsoft não publica ID original nestes arquivos nem altura/classificação, então IDs são hashes de geometria e a altura padrão de 6 m tem `heightSource: visual-default`. Os hashes dos quatro arquivos e a auditoria por fonte ficam no próprio JSON.

O setor Praia Central continua disponível com 605 vias, 2.532 edifícios (32 OSM + 2.500 Microsoft), 11 áreas verdes, 9 águas e 71 POIs. As duas opções compartilham o referencial, mas são alternativas sobrepostas; o manifesto ainda não descreve células adjacentes nem ativa streaming. Não foram criadas quadras: não há camada confiável de quadras pronta para este recorte. A água expandida não contém face oceânica fechada; rios, canais e corpos mapeados são mantidos, sem preenchimento marítimo inventado. Consulte `docs/GEOGRAPHIC_EXPANSION_AUDIT.md` para limites de fontes e auditoria comparativa.

## Auditoria da fase 03.5

Os JSONs originais foram preservados. Confirmados nesta execução: Praia Central 2.532 edifícios (2.530 `visual-default`, 2 `osm:building:levels`); Faixa Expandida 15.027 (15.003 `visual-default`, 23 `osm:building:levels`, 1 `osm:height`). Áreas e limites permanecem 3,2015 e 62,2482 km². A classificação HLOD ocorre em memória, a partir da proveniência existente; não regrava nem descarta footprints da fonte. Overrides manuais ficam separados em `src/world/overrides.ts`. O proxy de ocupação é aproximado, não constitui uma nova camada geográfica ou quadras reais.

O atlas cartográfico derivado do corredor mantém os 713 polígonos aquáticos em cada escala, incluindo buracos e ilhas. Simplificação topológica usa Shapely. Arquivos originais do OSM e setor integral permanecem preservados. O corredor jogável atual mede 1.111,986 km² e 23 setores; expansão para Ilha das Peças, Serra do Mar e outras áreas exige novas importações e auditoria de limites.

Atlas cartográfico retangular independente: bbox W−48,92/S−26,12/E−48,02/N−25,27; 8.839,792 km² em EPSG:31982, origem global inalterada. Extração OSM em quatro recortes com cache bruto e atribuição ODbL; costa OSM orientada gera terra/mar, refinada no trecho central. As 99 páginas de 8 km para cada escala intermediária/próxima carregam feições pela viewport. Área jogável continua 1.111,986 km².

## Auditoria de pontes 03.12.3

Nos setores JSON publicados, 0 de 7.497 vias do litoral conectado, 0 de 605 da Praia Central e 0 de 2.914 de Matinhos expandido preservam `bridge` ou `layer`. Isso é ausência de atributo no derivado, não prova de inexistência de pontes na fonte OSM. É necessário reextrair tags e conferir traçado e acessos antes de publicar estruturas elevadas.

## Recuperação de tags de pontes

Os snapshots OSM locais em `cache/corridor` mantêm `bridge` e outras tags; `corridor_export.py` e `build_map.py` agora as preservam no contrato `MapRoad` nas próximas gerações. Os JSONs atualmente publicados não foram substituídos. Contagens de elementos brutos podem conter sobreposição entre recortes e não correspondem a pontes únicas.
