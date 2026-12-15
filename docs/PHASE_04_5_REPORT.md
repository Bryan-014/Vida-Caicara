# 04.5 — Validação e otimização: resultados parciais

**Não há aceite integral da Fase 04 nem comprovação de desempenho no hardware-alvo.**

Baseline anterior às alterações: 97 testes frontend aprovados; `benchmarks/phase04-baseline-spatial.txt`, ensaio CPU com células 400/800/1.200 m. Resultados históricos da 03.5 foram preservados. `expanded-fast.json` permanece inválido por segundo plano, e solo histórico com teste concorrente não sustenta comparação controlada.

O ensaio novo `npm run benchmark:streaming` usa Baixo, alcance 1.400 m, spawn fixo, células de 800 m, um aquecimento e cinco amostras. Compara particionamento completo/residente no mesmo processo, sem árvores em ambos. Arquivo `benchmarks/phase04-streaming-cpu.json`. Não comparar suas durações diretamente com o baseline que inclui árvores. Ordem fixa/JIT e pouca repetição limitam conclusões.

Na Expandida: 15.027 → 7.915 edifícios, 2.914 → 1.782 vias, 50 páginas residentes / 104 descarregadas. Reserva estimada de páginas 11.343.728 bytes, mais base JSON de 1.053.697 bytes; **não é medição de heap nem consumo total do processo/GPU**. Na Praia, todas as 27 páginas cabem no alcance e permanecem residentes. O teste unitário de 100 alternâncias conserva um único payload quando o orçamento é uma página; não mede vazamento de GPU.

F3 acrescenta região, célula proprietária, páginas carregadas/em preparação/descarregadas/com falha, requisições, reserva estimada e tempo CPU de seleção/publicação. Métricas existentes de GPU/Rapier/HLOD/raster preservadas. Bytes e tempo de rede/leitura/parse são acumulados das respostas do streaming. Não confundir soma de requisições concorrentes com tempo de parede da inicialização.

Limitações observadas: navegador automatizado ocasionalmente em ~1 Hz, draw calls zeradas em janelas suspensas e timeout de controle. Essas amostras são inválidas para FPS/P95 comparáveis. Um teleporte inicial foi observado, mas hot reload invalida a tentativa subsequente de retorno como prova. Não foram realizados benchmark prolongado, comparação equivalente antes/depois no navegador, Firefox/mobile ou percurso intermunicipal.

Validação automatizada final e build estão registrados no relatório consolidado. Nenhum build/teste foi executado concorrente ao ensaio CPU `benchmark:streaming`.

Retomada: estabilizar publicação por célula, limitar trabalho geométrico e colliders, ensaiar 20–30 s de aquecimento + 30–60 s × três repetições em primeiro plano, repetir solo/altitude/orla/água/teleportes/retorno e sessão longa. Depois integrar progressivamente Guaratuba, Pontal, Paranaguá e Ilha do Mel e repetir a matriz. Nenhuma conclusão de adequação ao preset Baixo é inferida apenas dos testes unitários.

## Panorama regional — validação parcial de 14/12/2026

O panorama regional está separado dos recursos detalhados: após o recorte costeiro exato, malha DEM estática de 16.926 triângulos em Baixo/Médio ou 42.611 em Alto/Ultra, mais oceano vetorial e faixa visual de horizonte. A distância da câmera permanece em 35–76 km por preset no Litoral conectado; os raios de streaming e colisão não aumentam. Testes automatizados validam os dois arquivos binários, relevo da Ilha do Mel, mar confirmado antes preenchido por terreno, preservação dos destinos terrestres e menos de 1.000 m² de sobreposição geométrica terra/mar em cada nível. A contagem atual da suíte completa está no relatório consolidado.

O navegador automatizado exibiu o panorama em voo sobre Pontal, porém houve queda de frames e um erro interno do Chromium durante rotação da câmera. A captura não serve como benchmark nem prova da visibilidade da Ilha do Mel desde a orla. Repetir o roteiro manual do relatório consolidado, em primeiro plano, com cada preset e sem tarefas concorrentes. Registrar P95, geometria, colliders e memória após aquecimento; não declarar desempenho sustentado ou aceite visual antes dessa sessão.

Para a continuidade oceânica, repetir em Matinhos/Caiobá, Guaratuba, Pontal, Paranaguá e Ilha do Mel: olhar para o mar e girar 360°, caminhar e voar a 100/500/1.000/3.000/5.500 m, cruzar áreas marítimas em voo e alternar os quatro presets. Em cada vista, procurar bordas retangulares, faixas bege no mar, invasão sobre ilhas e mudança brusca de cor entre água local/intermediária/distante. O navegador automatizado desta execução concluiu Matinhos→Pontal e voo a 500 m, mas operou perto de 1 FPS e teve timeout em comando de UI; não há benchmark ou aceite visual integral. Capturar posição, direção, altitude, preset e imagem de qualquer falha remanescente.

## Continuidade visual — 03.12.1 · 14/12/2026

Texturização autorizada e implementada em etapa própria do roadmap, sem encerrar os aceites pendentes deste relatório. Cobertura terrestre está no material do DEM/panorama; oceano, DEM e fontes originais preservados, HLOD e streaming mantidos. Guaratuba recebe ocupação regional generalizada, respeitando oclusão. Validação completa e benchmarks sustentados continuam pendentes. Ver [relatório 03.12.1](PHASE_03_12_1_REPORT.md).
