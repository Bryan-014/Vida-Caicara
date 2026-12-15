# 04.4 — Mapa e teleporte: piloto Matinhos, integração global pendente

**Marco parcialmente implementado.** Mapa e minimapa recebem o conjunto residente sem voltar a carregar o JSON monolítico. A base guarda vias principais para orientação distante. `MapSelection.ts` aplica janela conservadora que inclui a rotação do minimapa, níveis de escala e tetos: 1.200 vias, 1.000 edifícios, 300 áreas verdes, 500 águas, 100 POIs. Edifícios só aparecem abaixo de 1.800 m de largura; vias locais, abaixo de 2.500 m. Os tetos podem omitir detalhes em alta densidade e não substituem tiles completos de mapa regional.

Hidrografia usa os polígonos comuns e fill-rule even-odd. Orientação, zoom, pan, camadas, posição e identidade visual existentes preservados. Detalhes de regiões descarregadas não aparecem até carga; a visão geral conserva vias principais. Ainda não há mapa das cinco regiões nem rótulos municipais globais.

O teleporte preexistente continua restrito ao painel de debug. A seleção é validada contra o DEM/cobertura atual; o destino e a posição de origem têm prioridade de dados essenciais. O estado só avança após disponibilidade territorial e as confirmações preexistentes de collider; Player mantém checagem Rapier de ocupação e espera de montagem. Cancelamento/timeout preservam a posição; a fila retira pedidos obsoletos na atualização seguinte. Altitude superfície, AGL atual e personalizada permanecem.

Testado no navegador um teleporte aéreo para X=3.000/Z=−4.000, 100 m AGL, dentro do recorte expandido; posição/câmera/F3 atualizados. Não prova superfície aquática real: o destino aparece como água não mapeada/terra porque o oceano está ausente. Retorno, água real, repetição longa e falha de rede durante a viagem ainda exigem validação visual. Testes automatizados cobrem regras de teleporte existentes e cancelamento/falha/cache novos, mas não equivalem à matriz completa com Rapier renderizado.

O limite atual é o recorte escolhido. Seleção por manifesto de setores/municípios ainda descarregados **não implementada**. Retomar depois do DEM em blocos e da publicação real das novas regiões.

## Continuação — atlas 2D independente (parcial)

Causa confirmada: o mapa recebia o `MapSector` montado com recursos 3D residentes. O filtro por largura eliminava detalhes distantes e o teto de 500 águas podia omitir corpos importantes. Criado atlas cartográfico offline em `public/maps/atlas/litoral-conectado`, com escalas distante (447 KB, 546 vias), intermediária (2,05 MB, 6.671 vias) e próxima (8,32 MB, 17.814 edifícios); todas preservam os 713 polígonos de água e seus anéis. `MapOverlay` carrega a escala apropriada independentemente do streaming 3D; minimapa usa o atlas próximo. SVG, controles e teleporte existentes permanecem.

O enquadramento usa o corredor atual de 1.111,986 km² e 23 setores. **A ampliação territorial pedida nesta continuação ainda está pendente.** Cobertura cartográfica atual: corredor integral do atlas; visual 3D: páginas residentes e panorama; jogável: DEM/colisores detalhados preparados. A abertura do mapa não aciona carga de geometrias 3D distantes. Falta validar visualmente oceano, baías, ilhas e transições de escala; a automação do navegador local foi recusada por limite de uso. Validar manualmente: selecionar Litoral conectado, abrir mapa em cada região, afastar até o limite, aproximar em Guaratuba/Paranaguá/Ilha do Mel e comparar costa e rios com o mundo 3D; usar F3 para teleporte e retornar a Matinhos.

### Ajuste de preenchimento cartográfico

Causa: o atlas anterior continha feições (vias, água, vegetação), mas não uma superfície contínua de terra e mar. A cobertura jogável era desenhada apenas como borda, e o fundo bege permanecia visível entre os recortes. O enquadramento ignorava a proporção real da viewport.

Adicionada uma base cartográfica regional gerada offline das linhas costeiras OSM dirigidas, preservando buracos e ilhas: 3.815,105 km² representados, dos quais 2.107,405 km² são faces de mar confirmadas e 1.707,701 km² de terra dentro do recorte cartográfico. É maior que os 1.111,986 km² do corredor jogável. A camada fica no atlas 2D em três escalas; não expande física nem streaming 3D. O SVG pinta mar e terra antes das feições e ajusta seu enquadramento à proporção da área disponível. O fundo fora da cobertura confirmada permanece neutro.

Validação pendente: inspeção visual do mapa em viewport ampla e estreita, baías e ilhas. Abrir “Litoral conectado”, abrir o mapa ampliado, observar o zoom inicial, alternar escalas e centralizar nas cinco regiões; comparar a costa do mapa com o 3D e testar teleporte F3. Não há aceite visual apenas pelos testes automatizados.

### Expansão retangular cartográfica — 14/12/2026

A base anterior cobria 3.815,105 km² no envelope aproximado W−48,75/S−26,00/E−48,20/N−25,40. A nova extração OSM ocupa W−48,92/S−26,12/E−48,02/N−25,27; o retângulo EPSG:31982 mede 8.839,792 km², limites locais [−38.118,69; −33.563,86; 54.040,59; 62.354,77] m. Mantido o corredor jogável de 1.111,986 km²/23 setores. O retângulo inclui Serra do Mar a oeste, continuidade costeira sul/norte e oceano a leste. Fonte: OpenStreetMap/Overpass, snapshots originais em `cache/corridor/atlas-rect-*.json`, ODbL; a grade DEM e física não foram expandidas.

Importadas feições de toda a nova extensão para o atlas independente: 1.253 vias principais no nível distante, 12.838 vias regionais nos níveis de detalhe, 7.850 polígonos aquáticos de origem OSM antes da seleção por escala, 3.803 áreas naturais, 9.576 edificações OSM e 1.734 POIs. As escalas intermediária/próxima usam 99 páginas de 8 km, carregadas pela viewport com cache de 64 páginas, concorrência de três pedidos e cancelamento ao mover/fechar. A base contínua de mar e terra deriva de costa OSM dirigida; o trecho central conserva a linha costeira de maior precisão. A checagem geométrica encontrou 0 km² sem classificação dentro do novo retângulo e 0 km² de sobreposição terra/mar. O mar classificado cobre aproximadamente 4.472 km². As bordas do retângulo ficam fora do enquadramento inicial com margem de navegação.

No SVG, nomes/ícones municipais, destino e jogador são desenhados por último; os limites técnicos não aparecem normalmente. O `viewBox` inicial preserva escala e proporção. Teleporte continua limitado ao corredor físico; a cartografia ampliada não cria destinos jogáveis.

Pendente: validação visual da nova extração, sobretudo costa rasterizada fora do trecho central (amostra espacial de 240 m), ilhas pequenas, transições de tiles e tempo de abertura em hardware limitado. Instruções: iniciar `npm run dev`, escolher “Litoral conectado”, abrir mapa, conferir vista inicial sem faixas cinzas, percorrer as quatro bordas com arraste e zoom, centrar nas cinco regiões, comparar costa/vegetação/água com OSM e testar F3 apenas dentro do corredor jogável. Não usar os testes automatizados como aceite visual.

### Continuidade entre níveis de zoom — correção

Diagnóstico: a base das escalas intermediária e próxima tinha apenas terra/mar; vegetação e águas menores só existiam nas páginas por viewport. A troca de escala publicava essa base antes dos tiles, criando desaparecimento temporário. O teto fixo de 300 áreas verdes também podia ocultar massas no recorte. A ordem anterior colocava vegetação acima de água. Não houve perda dos dados OSM de origem.

Correção: as 543 áreas verdes generalizadas e 2.637 corpos aquáticos relevantes do nível distante permanecem nas bases das três escalas. `composeAtlasPage` mantém essas feições na ausência de detalhe e substitui somente IDs iguais quando um tile refinado fica disponível. O limite de 300 áreas verdes foi removido; água agora é desenhada sobre vegetação. POIs são agrupados por célula de aproximadamente 32 pixels, priorizando nomes; mais marcadores surgem com aproximação. Pedidos obsoletos continuam cancelados e o cache de 64 tiles permanece. O pipeline reproduzível é `tools/geo-pipeline/build_cartographic_atlas.py`.

Validação automatizada cobre persistência da base, seleção sem corte de 300 polígonos, fallback e substituição seletiva, e espaçamento de POIs. A inspeção visual de ciclos de zoom nas cinco regiões, Serra e baías permanece necessária; os testes não provam ausência de piscadas no navegador.

### Teleporte intermunicipal — correção de prontidão

Causa rastreada: o streaming já selecionava recursos de origem e destino, mas a confirmação física esperava todos os colisores ativos numa área ampla (aproximadamente 950 m ao redor de ambos), inclusive células sem relação com o pouso. O limite global de colisores podia impedir indefinidamente essa condição. O Player encerrava após 8 s fixos e deixava `preparationMs=0` nos caminhos de falha. A pausa do mapa não desmontava o streaming, porém a preparação estava aninhada em `Physics` pausado.

A fila de páginas de edificações e DEM agora coloca o destino antes da origem, conservando o essencial desta última. A condição de prontidão verifica apenas células com edifícios a até 240 m do destino, além de páginas, DEM detalhado e colisores de terreno. O orçamento permite até 48 geometrias e 48 colisores extras, somente para trabalhos essenciais do teleporte e somente durante a preparação; a liberação segue o ciclo de vida dos recursos. `StreamedGeoWorld` foi movido para fora de `Physics`, mantendo o trabalho assíncrono ativo mesmo com a simulação pausada. Antes do reposicionamento, altitude/água/obstáculos são revalidados com o DEM detalhado e as páginas residentes. O teste Rapier de ocupação e três frames de estabilização permanecem.

O timeout agora falha após 20 s sem progresso ou 90 s totais, com etapa e motivo específicos; conclusão, cancelamento e falha registram duração. F3 exibe origem/destino, setor, páginas, DEM, colisores, orçamento e último progresso. Falhas HTTP/DEM essenciais encerram o pedido com mensagem própria; a fila libera prioridades temporárias no próximo ciclo. A posição original é preservada em falha/cancelamento.

Os caminhos de dados reais existem: Paranaguá precisa de 1 página essencial de edificações e 1 bloco DEM; Guaratuba 2/1; Pontal 1/1; Ilha do Mel 2/2; Matinhos 4/3. Testes automatizados cobrem prioridade nessas rotas, orçamento, aceitação física localizada, cancelamento e timeouts. A travessia visual/operacional em navegador, presets baixos, teleportes sucessivos e retorno ainda precisam ser reproduzidos pelo desenvolvedor antes do aceite integral. Procedimento: iniciar `npm run dev`, abrir F3, escolher “Litoral conectado”, ir ao mapa, selecionar Paranaguá e confirmar um ponto terrestre; acompanhar os contadores F3 até concluir; repetir no sentido inverso e em Guaratuba, Pontal e Ilha do Mel; cancelar um pedido em andamento e conferir que a posição não muda.

Complemento do painel F3: páginas essenciais solicitadas, carregadas e aguardando preparo agora são contadas separadamente; o tempo decorrido é atualizado também em falhas e cancelamentos.

### Persistência e centralização do mapa — 14/12/2026

O mapa global salva a largura de zoom em metros, a orientação norte/jogador e cada camada cartográfica no armazenamento de preferências existente. Após correção solicitada, toda abertura usa a posição exata do personagem, inclusive após teleporte, mantendo a largura salva. O centro não acompanha o personagem durante navegação; o botão “Centralizar no jogador” apenas reposiciona o centro, sem mudar o zoom. Arraste e zoom operam sobre a região explorada. Botões municipais e “Todo o corredor” permanecem disponíveis, com enquadramentos temporários. O minimapa continua independente. Testes cobrem normalização das preferências antigas; a verificação visual de reabertura nas cinco cidades ainda precisa ser feita.
