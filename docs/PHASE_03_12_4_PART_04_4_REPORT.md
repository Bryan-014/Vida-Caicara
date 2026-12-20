# Parte 01.4.4 — desempenho e estabilidade territorial

Data: 18/12/2026 (America/Sao_Paulo). **Estado: em andamento; aceite não concedido.** Esta rodada preservou a tela de carregamento, modelos 3D e física existentes. Os dados abaixo são medições do navegador automatizado local, não do hardware alvo.

## Implementação

O F3 oferece nove cenários de 30 a 300 s: parado, rotação de câmera, caminhada, corrida, condução urbana, condução rodoviária, voo baixo, voo intermediário e deslocamento prolongado. O modo aplica os controles do `GameRuntime`, usados pelo movimento e pela física reais. Carro e helicóptero exigem que o jogador entre no veículo antes da captura; o voo exige altitude estabelecida. Não há teleporte durante a coleta. Os percursos ainda seguem a direção inicial e **não têm seguimento automático da rede viária**. A validação de distância marca como inválida uma captura bloqueada. Cada cenário faz 5 s de aquecimento e uma coleta; o capturador A/B anterior de três repetições permanece.

O JSON exportado inclui timestamps e frametimes brutos, FPS médio, P50/P95/P99, 1% e 0,1% low, máximo, stalls acima de 50/100/250 ms, posição, distância, velocidade, altitude, células, colliders, geometrias, texturas, heap JS quando disponível, preparação geométrica, streaming e contadores dos workers a cada segundo. Picos acima de 50 ms associados temporalmente a eventos territoriais são exportados; associação temporal não prova causalidade. Heap JS é uma medição opcional do navegador, e `renderer.info.memory` conta recursos, não bytes de GPU.

O pool de workers agora deixa uma tarefa cancelada terminar quando não há trabalho mais prioritário na fila, ou quando a tarefa está próxima do tempo médio estimado de conclusão. Uma tarefa menos prioritária ainda pode ser interrompida cedo para liberar o worker. O F3 expõe workers criados, encerrados, cancelados, descartados, espera média na fila e tempo síncrono de `postMessage`. O excesso de CPU de inicialização é estimado pela primeira resposta, mas inclui despacho e transferência, portanto não é um tempo isolado de startup.

## Evidência e comparação

| Medida | Anterior documentado | Esta rodada |
|---|---:|---:|
| Maior job viário, 800 m, CPU isolada | 82,1 ms | Sem nova medição equivalente |
| Maior job viário, 400 m, CPU isolada | 27,6 ms | Sem nova medição equivalente |
| Maior job viário, 200 m, CPU isolada | 7,6 ms | Sem nova medição equivalente |
| Gameplay parado, 30 s | Sem baseline controlado | 31,44 FPS; P95 83,5 ms; P99 103,7 ms; 193 frames >50 ms |
| Gameplay caminhada, 60 s | Sem baseline controlado | 29,77 FPS; P95 85,6 ms; P99 101,9 ms; 407 frames >50 ms; percurso bloqueado |

Os três primeiros valores vêm de [01.4.2](PHASE_03_12_4_PART_04_2_REPORT.md), em CPU isolada; não são FPS nem draw calls. A subdivisão 200/400 m **não foi implementada**, pois ainda falta comparação em condução e voo. Os dois benchmarks de gameplay foram feitos em 1059×1020, DPR 1, setor `litoral-conectado`, desenvolvimento. Os [dados brutos parado](benchmarks/phase03-12-4-part04-4/idle-development.json) e [caminhada](benchmarks/phase03-12-4-part04-4/walk-development.json) preservam o formato da versão executada. A caminhada avançou aproximadamente 14 m incluindo aquecimento e somente 6 m durante a coleta; o JSON bruto antigo indica `valid: true` pelo tempo de captura, mas o critério de distância adicionado depois a torna **inválida para streaming**. O heap variou de 232 para 506 MiB durante essa coleta e posteriormente caiu; isso sozinho não demonstra vazamento. Colliders permaneceram em 231 na amostra parada e na caminhada bloqueada, sem provar continuidade em travessia.

Na sessão inicial antes da última alteração de política, o F3 registrou 34 workers criados, 32 encerrados e 142 cancelamentos durante o carregamento; a amostra parada subsequente não criou workers adicionais. Após a alteração final de política, uma recarga de desenvolvimento observou 2 workers criados, nenhum encerrado, 98 cancelamentos e 25 trabalhos descartados, mas não é comparação A/B controlada. Essa observação sugere redução de recriações, sem quantificar ganho de FPS. `postMessage` acumulou 2.200,7 ms no primeiro carregamento, embora o total misture muitos envios. Leitura do corpo de páginas, JSON.parse, composição e commits ainda precisam de perfil por operação. O F3 apontou um pico de 1.549 ms temporalmente próximo de publicação territorial durante recarga/HMR, mas não isolou sua causa.

## Capturas e inspeção visual

- [Tela de carregamento](benchmarks/phase03-12-4-part04-4/loading.jpg): imagem e status visíveis em 1059×1020.
- [Mundo e F3](benchmarks/phase03-12-4-part04-4/f3.jpg) e [caminhada](benchmarks/phase03-12-4-part04-4/walk.jpg): runtime abriu e o painel exibiu os novos controles.

Uma tentativa de viewport 1280×720 foi recortada pela área útil do navegador embutido para 748×720; ela não constitui evidência de 16:9 e foi descartada.

O ruído branco no asfalto **não teve causa identificada** nesta rodada. O F3 permite isolar texturas, marcações, cruzamentos, terreno, sombras, DPR e LOD detalhado, mas faltam imagens da mesma câmera/posição com o artefato presente e controles alternados. Nenhuma correção global de material ou profundidade foi aplicada sem essa identificação. Ultrawide e mobile em paisagem, tela de erro e retorno repetido ao menu também permanecem sem validação visual completa. Durante recarga de desenvolvimento, o console registrou `Maximum update depth exceeded`; a origem não foi isolada. Não foi observado `prepared is undefined` nas amostras, mas sua ausência geral não está comprovada.

## Reprodução e próximos critérios

1. Execute `npm run dev` ou `npm run build && npm run preview`. Abra `litoral-conectado` e F3.
2. Selecione o cenário. Para condução/voo, posicione o veículo num corredor compatível e assuma o controle. Para voo, estabeleça altitude antes de iniciar. Mantenha aba visível; não altere preset, resolução ou posição inicial entre repetições.
3. Inicie o percurso, aguarde o término e exporte o JSON. Confira `valid`, distância, coordenadas, frames, memória e eventos. Repita três vezes no mesmo hardware e compare com a versão anterior sob as mesmas condições.
4. Para o ruído branco, fixe câmera e posição em um local que reproduza o defeito. Alterne uma opção do F3 por vez e salve capturas com as coordenadas, material, sombras e DPR. Só então aplique correção específica.
5. Execute pelo menos 300 s de deslocamento efetivo, ida/volta e retorno ao menu na mesma sessão; acompanhe geometrias, texturas, colliders, heap após GC e workers. Repetir em desenvolvimento e produção, com caminhada, carro e helicóptero.

Verificação automatizada final: 202 testes TypeScript e 42 Python passaram; o build de produção e `git diff --check` passaram. O build mantém aviso de chunk grande. A física veicular tem testes, mas não houve validação manual completa nesta rodada. Permanecem sem aceite: comparação antes/depois controlada, redução comprovada de stalls, percurso real de 5 minutos, memória prolongada, continuidade de colliders em travessia, ruído branco e aprovação manual do desenvolvedor. Não iniciar 01.5–01.7 nem Parte 02.
