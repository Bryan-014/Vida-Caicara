## Retomada 14/12/2026 — HLOD incremental

Implementados arrays estáveis por categoria e snapshots HLOD que reconstroem somente pais modificados. Cache de detalhes permanece entre publicações do mesmo setor; revisões de feições com ID igual invalidam geometria/seleção. Testes e ensaio de reutilização no [consolidado](PHASE_04_REPORT.md). Ainda existe varredura dos residentes e particionamento global das outras camadas. DEM em blocos e tetos globais continuam pendentes. As limitações abaixo descrevem o checkpoint anterior quando indicam reconstrução integral de HLOD.

# 04.1 — World Streaming: piloto implementado, aceite parcial

13/12/2026. **Não equivale ao encerramento integral do marco 04.1.** Os dois recortes de Matinhos continuam ambientes alternativos. Não existe ainda travessia entre municípios.

## Implementação

`tools/geo-pipeline/streaming.py` transforma os JSONs reais existentes em manifestos pequenos, base comum e páginas por categoria. `StreamedGeoWorld` substitui o download monolítico na sessão normal. `GeoWorld`/`JsonMapLoader` permanecem disponíveis para ferramentas e compatibilidade. Nenhum JSON detalhado foi importado no bundle do jogo.

Mantidos EPSG:31982, origem `[746096.464, 7141176.729]`, metros, X=leste e Z=−norte. Células proprietárias de 800 m: 8 na Praia, 56 na Expandida. São proprietárias de feições, não tesselação completa da cobertura: as 68 células do particionamento visual antigo incluem fragmentos de vias/áreas e não são uma contagem equivalente.

Cada feição tem um único proprietário; vias e polígonos não são cortados nem reamostrados. Os bounds de cada página abrangem suas feições completas, inclusive extensões além da célula proprietária. Isso evita duplicar edifícios e quebrar rios/vias neste piloto. O DEM e a hidrografia completos de cada recorte permanecem na base comum, sem novas costuras ou profundidades inventadas.

Estados por recurso: `unloaded`, `requested`, `loading`, `preparing`, `available`, `failed`. Disponibilidade dos dados não é declarada como disponibilidade física: há espera de montagem e preservação das confirmações dos colliders no teleporte. Páginas de edifícios num raio conservador de 240 m do jogador/destino têm prioridade independentemente da câmera. Próximos passos de movimento são bloqueados em cobertura indisponível e água conhecida; voo mantém acesso à água mapeada.

Previsão usa dois segundos de velocidade, limitada a 1.600 m por eixo; retenção tem histerese de 160 m. O raio detalhado é limitado a 2.200 m neste piloto. Raster distante pode entrar a 2.000 m durante streaming, preservando os limites de textura existentes. HLOD e suas subdivisões urbanas não foram redimensionados.

## Orçamentos e descarte

- Até 72 páginas, duas requisições simultâneas e quatro admissões por atualização de 200 ms.
- Reserva de 24 MiB para páginas, estimada como quatro vezes seus bytes JSON. **Não é medição de heap, limite de GPU nem memória total do jogo.** Base, manifesto, objetos Three/Rapier e buffers de resposta estão fora dessa estimativa.
- Publicação visual agrupada em até um segundo; mudanças de dados essenciais não aguardam essa janela. Carregamento visual não bloqueia movimento depois da prontidão essencial.
- AbortController cancela pedidos obsoletos; identidade da requisição impede callbacks atrasados de repovoar o cache. Descarte elimina referências a payloads. Remoção dos objetos da árvore usa o descarte existente de geometrias e materiais; raster mantém tratamento de callbacks após unmount.
- Ainda faltam tetos globais de geometrias/colisores/bytes GPU e preparação geométrica com orçamento real por frame. O limite de admissões não limita o tempo de uma construção geométrica síncrona.

## Verificação e limitações

Testes cobrem manifesto, orçamento, prioridade, descarregamento/reentrada, cancelamento tardio, falha fechada, descarte, ciclo equivalente ao cleanup StrictMode e 100 mudanças de conjunto residente. Round-trip Python compara todas as feições, origem, DEM e águas com os arquivos originais. Proteções Rapier e StrictMode preservados.

Observado no navegador: inicialização da faixa expandida no Baixo, personagem, cenário, minimapa, F3/HLOD e teleporte aéreo para X=3.000/Z=−4.000. Uma observação de retorno coincidiu com hot reload e **não conta como validação do retorno**. A automação teve limitação de segundo plano e timeout; não há aceite de FPS, travessia contínua ou ausência de vazamento de GPU em sessão longa.

O renderer ainda recompõe o particionamento/HLOD ao publicar páginas. Isso pode causar picos de CPU, mesmo com menos dados residentes. Resolver atualização por célula e fila de preparação geométrica antes de importar milhares de células. DEM ainda residente e collider integral por recorte: não escalar esta estratégia diretamente para o envelope regional.
