# Parte 01.4 — segunda rodada, 17/12/2026

Estado: alterações estruturais implementadas; aceite pendente. Partes 01.5–01.7 e Parte 02 bloqueadas.

## Diagnóstico e baseline

A primeira rodada observou 4.316 ms acumulados em 121 construções viárias. Esse acumulado não identifica sozinho um stall específico. Antes das alterações desta rodada foi executado `tools/road-generation-profile.ts`; saída em `docs/benchmarks/phase03-12-4-part04-2/before-cpu.txt`. O mesmo microbenchmark foi repetido depois (`after-cpu.txt`). Ele mede CPU isolada, não frames ou transferência entre threads. O algoritmo geométrico foi preservado: a otimização principal altera a thread onde o cálculo ocorre.

Não foi possível concluir baseline e comparação de gameplay: a tentativa de recarregar o navegador automatizado atingiu timeout de revisão automática; a única repetição retornou `browser.user is unavailable`. Portanto FPS, P95/P99, lows, stalls, long tasks, memória real e percursos de condução/voo antes/depois permanecem sem resultados comparáveis. Não há alegação de ganho nesses indicadores.

## Workers e integração

`RoadMeshData.ts` extrai a preparação existente das ruas, inclusive detalhes, cruzamentos e normais. `workers/WorldWorker.ts` executa o cálculo e transfere Float32Arrays. Nenhum objeto Three.js é transferido. O worker usa Three internamente para calcular normais; os objetos transitórios são descartados antes da resposta. `WorldWorkerPool.ts` mantém até dois workers reutilizáveis, fila de até 64 tarefas, IDs, prioridade near/mid/far, deduplicação por proprietário, cancelamento lógico, tratamento de erro e descarte de respostas obsoletas. Workers são terminados após o último consumidor sair. Uma tarefa já iniciada termina no worker, mas sua resposta cancelada não é publicada.

`useRoadWorker` envia somente o contexto necessário do bairro, sem `sourceArrays`. Mudança de dependências cancela a assinatura anterior. A integração Three continua na thread principal e passa pelo `PreparationBudget`; GPU upload e commit React continuam síncronos. O total de CPU do algoritmo não foi eliminado. Falta validar custo de structured clone, memória e comportamento em Android/WebView. Não há fallback silencioso para cálculo pesado síncrono quando Worker falha.

## Física

Colliders de edifícios foram divididos em lotes de até 24 footprints. Cada lote agrupa as superfícies existentes em uma única malha física, sem atributos de renderização. A prontidão da célula só é publicada quando todos os lotes estão preparados. O orçamento admite no máximo um trabalho de collider por frame, coordenado com os limites existentes. O tamanho de 24 é inicial, sujeito a medição no hardware alvo. A criação efetiva Rapier ainda acontece no commit React e uma operação individual não é interrompível. Terreno continua no pipeline existente; remoção e simplificação mais ampla permanecem pendentes. Dirigibilidade e controle de voo não foram alterados.

## Experimento espacial

Amostra: 150 vias do setor publicado, três repetições, sem GPU. Arquivo bruto: `partition-cpu.json`.

| Célula | Geração total por repetição (ms) | Maior job (ms) | Buffers (bytes) | Lotes de materiais | Células com vias |
|---|---|---|---|---|---|
| 800 m | 317,9 / 225,0 / 214,4 | 82,1 | 10.660.752 | 55 | 12 |
| 400 m | 236,7 / 209,3 / 218,5 | 27,6 | 10.729.296 | 127 | 31 |
| 200 m | 229,7 / 199,6 / 208,1 | 7,6 | 10.911.168 | 333 | 87 |

Lotes não são draw calls medidos. Não foram medidos frametime nem frequência de carregamento nessa comparação. Os contextos espaciais mudam com o tamanho e podem afetar detalhes nas bordas. O resultado indica trabalhos menores e mais lotes; preservou-se a grade territorial de 800 m e os dados publicados.

## Ruído branco

As duas imagens do desenvolvedor foram examinadas. A primeira mostra pontos claros predominantemente no asfalto; a segunda não mostra o mesmo padrão com clareza. A textura `asphalt.png` possui canais entre 56 e 131, sem pixels acima de 180, portanto o arquivo não contém pontos brancos literais. Isso não exclui shader, iluminação, geometria ou profundidade. Nenhuma causa foi confirmada e não se alteraram globalmente altura das ruas, câmera ou origem.

O controle F3 “Texturas viárias” agora aplica material sólido também no modo básico e aos cruzamentos. Antes, o modo básico ignorava esse controle. Para reproduzir: manter posição/câmera/preset, alternar somente texturas; depois marcações, cruzamentos, terreno, sombras, DPR, um por vez. Registrar posição e imagem de cada variante. Capturas antes/depois da correção ainda não existem, porque a causa permanece aberta e o navegador automatizado ficou indisponível.

## Verificação e pendências

Testes adicionados: limite de concorrência, deduplicação por proprietário, cancelamento com resposta atrasada, equivalência de posições com a função original e transferência/reconstrução de buffers. Após as alterações finais: 190/190 testes TypeScript em 37 arquivos, 42/42 testes Python no ambiente `.venv-geo` e build de produção aprovados. O build emite o aviso existente de chunk acima de 500 kB; o worker gerado tem aproximadamente 88 kB. `git diff --check` passou. A matriz de movimento, mudança de direção, teleporte em voo, memória prolongada, remoção de colliders e prontidão física real continua necessária. Não confundir testes unitários de fila com validação de gameplay.

Para executar: `npm run dev`; F3; três séries de 30 s no mesmo percurso e preset. Repetir caminhada, travessia de células, carro, viatura, voo baixo, pouso, rotação, retorno e teleporte. Comparar JSONs do FrameBenchmark e Performance do navegador. O relatório de primeira rodada permanece histórico. Esta rodada ainda não satisfaz todos os critérios de aceite.
