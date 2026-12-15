# 03.12.2 — Checkpoint de retomada

Data: 14/12/2026. Unidade A iniciada; B–E não iniciadas. A etapa não está concluída nem aceita.

Diagnóstico inicial confirmado no código: `corridor_export.py` preserva os footprints Microsoft somente do conjunto histórico expandido de Matinhos (`legacy['buildings']`). O manifesto regional foi gerado a partir desse extrato, portanto as quatro regiões restantes não receberam a mesma complementação. Isso é uma causa de lacuna nos dados, mas ainda não exclui filtros de runtime/HLOD como causas adicionais. `supplement_buildings.py` já possui deduplicação e proveniência para um setor; deve ser reaproveitado. Nenhuma nova edificação, ponte ou vegetação foi publicada nesta execução.

O repositório não fornece metadados Git utilizáveis (`git status` falha); preservar os arquivos e evitar regeneração destrutiva de dados originais.

Próxima unidade concreta: auditar contagens por região em fonte/exportação/manifesto/residência e o entorno do IFPR; localizar tiles Microsoft já armazenados em `cache`, aplicar a complementação existente nas áreas jogáveis ausentes, regenerar páginas/rasters/máscaras derivadas e validar. Se os tiles faltarem, registrar a limitação e seguir às correções independentes da física, depois pontes e vegetação. Executar frontend, Python e build ao fechar cada checkpoint relevante.

As 146 verificações frontend, 41 Python e build citados pelo usuário pertencem à etapa 03.12.1; não são resultados da 03.12.2.

## Retomada efetiva — Unidade A

Quatro tiles Microsoft licenciados foram localizados em `cache/sources/microsoft/2026-11-12`. Criado `supplement_corridor.py` para complementar toda a cobertura jogável regional preservando OSM como prioridade, IDs estáveis, origem EPSG:31982 e os dados de entrada. A deduplicação de `microsoft_buildings.py` agora usa STRtree para filtrar candidatos de interseção antes do cálculo de área, sem mudar o limiar de 50%. O ensaio está em processamento para `/tmp/litoral-supplemented.json`; nenhum dado publicado foi sobrescrito. Próxima ação: conferir o audit JSON, comparar contagens por região, validar e publicar atomicamente as páginas derivadas. As unidades B–E ainda não estão concluídas.

## Unidade A — publicação regional

O pipeline reaproveitou quatro tiles Microsoft `2026-11-12` do cache, CDLA-Permissive-2.0. 887.143 feições fonte, 122.177 intersectaram a cobertura; 2.230 foram descartadas como equivalentes a OSM. Foram adicionadas 104.988 construções; 14.683 já existiam. A auditoria regional anterior/posterior está em `benchmarks/phase03-12-2-buildings.json`. Paranaguá passou de 1.520 OSM/zero Microsoft para 1.520 OSM/44.622 Microsoft; Pontal, de 194/zero para 194/23.885; Ilha do Mel, 600/zero para 600/154. Guaratuba e Matinhos já recebiam parte dos footprints históricos por sobreposição do recorte antigo, corrigindo a hipótese simplificada do checkpoint inicial.

O arquivo setorial publicado foi atualizado com proveniência, e 545 páginas de edifícios foram publicadas no manifesto existente. O algoritmo de streaming, HLOD e limites residentes não foi alterado. O mapa e máscaras derivados ainda precisam ser atualizados, e a validação no entorno do IFPR, runtime e desempenho sustentado ainda está pendente. A publicação foi feita a partir de arquivo intermediário; snapshots geográficos OSM e tiles Microsoft originais permanecem intactos.

## Unidade B — checkpoint parcial

O gate de streaming projetava a próxima posição apenas 0,8 m à frente, o que podia deixar o player encostar em uma borda antes de solicitar as páginas/colisores. A margem passou a 1,5 m no `Player`, preservando o gate de segurança e a independência do voo. Diagnóstico de raio, normal, categoria, proprietário, distância ao bloco DEM e botão de cópia já existiam em F3 e permanecem. A correção não prova que todos os obstáculos invisíveis relatados tenham a mesma causa. A duplicação de IDs de blocos DEM havia sido corrigida na 03.12.1; não foi reaberta.

## Estado de execução desta retomada

`npm test`: 146 testes frontend aprovados (execução nova). Suite Python: 41 aprovados após correção do caso sem OSM no índice espacial. `npm run build`: aprovado após a alteração do gate do Player. Nenhuma validação visual regional, benchmark sustentado ou travessia de ponte foi realizada nesta retomada. O pipeline de máscaras terrestres está em geração; os rasters urbanos do corredor ainda não possuem pipeline de publicação regional correspondente. HLOD e runtime continuam usando os limites existentes (72 recursos, reserva estimada de 24 MiB). Pontes e vegetação tridimensional ficam pendentes; não há aceite da etapa.

A regeneração das três máscaras terrestres concluiu a partir das páginas publicadas, incluindo o novo footprint regional. O atlas cartográfico e raster urbano regional continuam pendentes de integração e validação.

## Continuação — refinamento parcial de fachadas (14/12/2026)

Arquivos alterados: `src/core/world/GeoWorld.tsx` e `src/core/world/SurfaceMaterials.tsx`. Os detalhes instanciados de portas e janelas agora também abrangem os footprints Microsoft; o limite passou a 8 pavimentos visuais e 16 colunas por lado, mantendo espaçamento aproximado de 3,2 m. O shader de acabamento passou de variação de 1,5% para 12% e frequências métricas mais visíveis. `npm run build` aprovado nesta continuação. Ainda faltam atlas de fachadas, validação visual no runtime, rasters/atlas urbanos, física, pontes e vegetação; nenhuma dessas unidades está concluída.

## Correção do padrão quadriculado — checkpoint parcial

Arquivo alterado: `src/core/world/SurfaceMaterials.tsx`. A multiplicação de senoides de alta frequência em X/Z/Y produzia interferência regular, amplificada pela alteração anterior para 12%. Substituída por variações de baixa frequência e amplitudes específicas por acabamento, com chave de programa atualizada. Build aprovado e 146 testes frontend aprovados nesta execução. A correção visual ainda requer captura comparativa no runtime; não constitui atlas de texturas nem conclusão do refinamento artístico. Atlas de fachadas, derivados urbanos, física, pontes e vegetação seguem pendentes.

## Texturas artísticas — checkpoint funcional parcial (15/12/2026)

Criados `tools/geo-pipeline/generate_art_textures.py` e 13 PNGs originais 256×256 em `public/textures/art/`: reboco, tijolo, concreto, telha cerâmica, metal, madeira, asfalto, calçada, grama, terra, areia, rocha e atlas de fachada. `src/core/world/ArtTextures.ts` compartilha carregamento, mipmaps, filtragem e descarte por referência. `src/core/world/SurfaceMaterials.tsx` conecta mapas de reboco, tijolo, concreto, cerâmica, metal e asfalto aos acabamentos usados pelas edificações e vias. `src/core/world/GeoWorld.tsx` liga o atlas aos planos instanciados de portas e janelas.

Validação nova: 146 testes frontend aprovados; `npm run build` aprovado. Limites conhecidos: a UV do atlas ainda usa o plano completo para cada instância, sem seleção correta das células; texturas de calçada, grama, terra, areia e rocha foram criadas, mas ainda não estão aplicadas no terreno. Não houve captura comparativa nem prova visual de aplicação correta. Portanto, a unidade artística não está concluída. Próxima tarefa concreta: separar UVs de janela e porta no atlas e implementar mapeamento métrico dos acabamentos compartilhados; depois integrar as texturas de terreno e realizar comparação em runtime. Atlas cartográfico, raster urbano, física, pontes, vegetação e benchmarks continuam pendentes.

## Integração artística — checkpoint de 15/12/2026

Arquivos alterados: `src/core/world/FacadeAtlas.ts` (novo), `src/core/world/GeoWorld.tsx`, `src/core/world/ArtTextures.ts`, `src/core/world/SurfaceMaterials.tsx`, `tests/facade-atlas.test.ts` (novo). As geometrias compartilhadas de porta e janela agora possuem UVs restritas às células corretas do atlas de 256 px, com margem interna de 2 px. O atlas usa filtragem linear sem mipmaps para impedir vazamento de células; as demais texturas mantêm mipmaps. Paredes, telhados e vias agora amostram os PNGs em coordenadas mundiais métricas, em vez das UVs arbitrárias das geometrias; o mesmo material continua compartilhado por cor/categoria. A escolha de acabamento de vias passa a usar terra para algumas cores de trilha e calçada para cores de pavimento. O DEM usa a máscara georreferenciada existente para misturar as texturas de grama, areia, terra, rocha e calçada próximas à câmera. Essas escolhas são estilizações por paleta, não observações de material real em cada ponto.

Validação executada após as alterações: 147 testes frontend aprovados, incluindo o teste novo de células UV; build TypeScript/Vite aprovado. Não foi feita captura antes/depois nesta execução; aplicação visual, escala percebida, seleção de materiais em todos os tipos de via e custo GPU do shader do terreno ainda exigem inspeção no runtime. Não declarar a unidade concluída antes disso. Inspeção manual reproduzível: no mesmo ponto e direção de câmera, conferir uma janela e porta a menos de 10 m em Matinhos e Paranaguá (incluindo footprint Microsoft), rua/trilha e margem de calçada, praia e encosta com preset Baixo e Alto; observar troca de LOD ao afastar. Pendências: atlas cartográfico, raster urbano regional, física territorial, pontes, vegetação e benchmark sustentado.

## Pontes — auditoria antecipada em 03.12.3

A implementação de pontes foi autorizada antecipadamente, mas os dados `roads` publicados não preservam `bridge`/`layer` (0 de 7.497 no litoral conectado). A fase de pontes continua pendente de auditoria da fonte, exportação de tags e validação geográfica. Ver [PHASE_03_12_3_REPORT.md](PHASE_03_12_3_REPORT.md).

## Atualização do checkpoint veicular

Snapshots OSM em `cache/corridor` preservam tags `bridge`; os exportadores e `MapRoad` passaram a carregá-las em futuras gerações. Nenhuma página publicada nem ponte física foi alterada nesta execução. Detalhes em [PHASE_03_12_3_REPORT.md](PHASE_03_12_3_REPORT.md).
