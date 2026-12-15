# Fase 03.3 — auditoria de expansão geográfica

## Resultado executável

A Faixa Urbana Expandida foi gerada com dados vetoriais OSM consultados ao vivo, Copernicus DEM GLO-30 e footprints complementares Microsoft. O JSON está em `public/maps/sectors/matinhos-urbano-expandido.json` (~6,125,398 bytes); a opção está registrada em `public/maps/manifest.json` e pode ser selecionada em Configurações → Ambiente. Praia Central permanece selecionável e na mesma posição do mundo.

## Recortes e coordenadas

| Setor | BBOX (oeste, sul, leste, norte) | Área EPSG:31982 | Dimensão projetada |
|---|---|---:|---:|
| Praia Central | `(-48.545, -25.827, -48.527, -25.811)` | 3,2015 km² | 1.838,4 × 1.806,7 m |
| Faixa Urbana Expandida | `(-48.575, -25.865, -48.505, -25.785)` | 62,2482 km² | 7.185,7 × 8.995,8 m |

A ampliação equivale a 19,44 vezes a área anterior (+59,0467 km²). O retângulo cobre faixa costeira e urbana mais ampla de Matinhos; esta auditoria não atribui nomes específicos a bairros porque não foi localizado um dataset verificável de limites de bairro para confrontar os limites do recorte. O global origin no manifesto é `[746096.464, 7141176.729]`, igual à origem publicada anterior. O eixo X representa leste e Z representa norte negativo, escala 1 m = 1 unidade. A grade DEM é 241 × 301, sem nodata, com valores 0–449,2 m.

## Fontes, licença e decisão

| Fonte | Uso e cobertura | Licença/atribuição | Limitações |
|---|---|---|---|
| [OpenStreetMap / Overpass](https://www.openstreetmap.org/copyright) | Vias, edifícios, áreas naturais, água e POIs; consultado no endpoint regional SA em `2026-12-10T21:21:06Z`. | ODbL 1.0; atribuir © OpenStreetMap contributors. | Cobertura comunitária desigual; sem face oceânica fechada no recorte. |
| [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints) | Quatro tiles edição 2026-11-12, 887.143 linhas-fonte; footprints adicionais após filtros e dedupe. | [CDLA Permissive 2.0](https://github.com/microsoft/GlobalMLBuildingFootprints/blob/main/LICENSE); preservar atribuição, edição e hashes. | Detecções de imagem podem omitir/falsar edifícios; sem ID estável, uso ou altura nos tiles utilizados. |
| [Copernicus DEM GLO-30](https://registry.opendata.aws/copernicus-dem/) | DSM reamostrado no setor, EPSG:31982. | Dados públicos Copernicus; registrar produto, versão e crédito. | ~30 m, datum EGM2008; DSM pode refletir copas/telhados; não cria costa. |
| [IBGE — áreas urbanizadas](https://www.ibge.gov.br/geociencias/cartas-e-mapas/redes-geograficas/15789-.html) | Avaliada como referência de extensão urbanizada. | Seguir termos e atribuição IBGE se utilizada. | Máscara/classe urbana, não footprint individual; não integrada no renderer. |
| [Paraná Interativo — camada municipal](https://paranainterativo.pr.gov.br/interativo2/rest/services/Base_Cartografica/Base_Cartografica_Municipal/MapServer/2374) | Camada CAD EPSG:31982 com linhas relacionadas a edificações. | A camada consultada não declara licença de reutilização. | Não usada: linhas CAD não equivalem a footprints fechados e licença não confirmada. |

Não foram usados mapas raster como geometrias, nem dados sintéticos. A área estadual/municipal sem licença clara não foi incorporada.

## Auditoria de feições

| Camada | Praia Central anterior | Praia Central publicada | Faixa expandida publicada |
|---|---:|---:|---:|
| Vias | 605 | 605 | 2.914 |
| Edificações | 32 OSM | 2.532 (32 OSM + 2.500 MS) | 15.027 (344 OSM + 14.683 MS) |
| Áreas verdes | 11 | 11 | 128 |
| Água | 9 | 9 | 92 |
| POIs | 71 | 71 | 172 |
| Quadras vetoriais | não disponíveis | não disponíveis | não disponíveis |

Na expansão, os quatro tiles Microsoft somam 887.143 feições de origem. 14.996 intersectam o setor; 34 falham o confidence mínimo, 2 falham a área mínima, 30 geometrias foram reparadas, 1 permaneceu inválida após arredondamento e foi descartada, 279 duplicações contra OSM foram removidas e 14.683 foram exportadas. OSM forneceu 344 footprints, totalizando 15.027. Metadados, filtros, origem, licenças, hash dos tiles e contagem por fonte acompanham o JSON. As áreas verdes, água e POIs são tags reais OSM. Não foi derivada uma malha de quadras.

## Setores e continuidade

`public/maps/manifest.json` mantém EPSG:31982, metros, origem global anterior e limites projetados absolutos. Praia Central e Faixa Urbana Expandida têm o mesmo `projectedOrigin`; não há deslocamento do setor conhecido. O contrato `MapSectorDescriptor`, cálculo de offset e teste de adjacência estão preparados. Os dois registros atuais são alternativas sobrepostas, com `neighbors: []`, e não uma tesselação de células. `GeoWorld` carrega um setor selecionado por vez; streaming, unload e integração simultânea de setores não estão implementados. Costuras DEM, junções viárias e dedupe de borda entre setores adjacentes, portanto, ainda não foram validadas.

A cena 3D, minimapa e mapa SVG recebem o mesmo objeto de setor selecionado. Não há segunda cena Three.js. O DEM do recorte expandido não tem nodata e usa o mesmo tile Copernicus, mas isso não constitui prova de costura com outro recorte gerado em grade diferente.

## Desempenho e validação

| Medida | Praia Central | Faixa expandida |
|---|---:|---:|
| JSON do setor | 984.910 bytes (~0,94 MiB) | 6.125.398 bytes (~5,84 MiB) |
| Edificações | 2.532 | 15.027 |
| Vias | 605 | 2.914 |
| Grade DEM | 63 × 62 | 241 × 301 |

O renderer agrupa geometria e colliders trimesh estáticos de edifícios por material; os footprints sem classificação não ganham fachadas ou telhado de uso inventado. Build mede pacote assíncrono do mundo em 3.199,19 kB antes de gzip e 1.093,49 kB gzip. Não foram coletados FPS, RAM, draw calls ou tempo de entrada cronometrado em máquina de referência, então não afirmo ganho ou adequação a computadores modestos. A expansão carrega todos os objetos simultaneamente e deve ser perfilada em hardware modesto antes de crescer novamente.

Validação automatizada: 32 testes Python e 32 testes Vitest passaram; `npm run build` passou, com aviso do Vite sobre chunk maior que 500 kB. No navegador, a opção expandida abriu; minimapa e mapa completo mostraram a faixa e as camadas, primeira/terceira pessoa alternaram, e o personagem avançou cerca de 1,6 m após reset do spawn sem perder o piso. Na primeira entrada com a aba em segundo plano, a inspeção encontrou queda abaixo do terreno (Y≈−269 m); Voltar ao spawn reposicionou em Y=5 m e o movimento subsequente foi estável. Foi então acrescentada uma salvaguarda ao Player geográfico: ao passar 12 m abaixo da elevação mínima do DEM, volta ao spawn e zera a velocidade. A regra tem teste unitário, mas o reteste visual após esta alteração não terminou porque a automação do navegador passou a exceder o tempo limite. O renderer de colisão apareceu no chão, mas não foi possível medir collider coverage de todos os 15 mil footprints.

## Pendências e recomendação

1. Dividir a faixa ampla em setores menores contíguos com grade comum e limites sem lacunas; os dois mapas atuais são opções alternativas, não vizinhos.
2. Validar continuidade de terreno, vias, footprints, spawn e mapas através de limites; só depois implementar streaming.
3. Adquirir limites oficiais de bairros para documentar nominalmente quais regiões são cobertas.
4. Investigar com município/estado uma licença explícita para os dados CAD e validar se é possível reconstruir polígonos.
5. Obter costa conectada que feche uma face marítima válida; manter oceano omitido até lá.
6. Medir FPS, draw calls, memória e tempo de carregamento na cena expandida em equipamento modesto; verificar colisão e movimento interativo.

A expansão territorial com dados reais está selecionável como um único mapa, e o referencial não desloca Praia Central. A fase ainda não cumpre integralmente o objetivo de setores independentes/streaming, não dispõe de perfil de desempenho, e deve confirmar visualmente a salvaguarda de recuperação de spawn após suspensão/retomada da aba. Próxima etapa recomendada: pilotar duas células adjacentes com DEM comum e auditoria de borda, medir custo do setor de 15 mil edifícios e corrigir/retestar spawn ao suspender/retomar a aba; não iniciar sistemas de NPCs, veículos ou economia.
