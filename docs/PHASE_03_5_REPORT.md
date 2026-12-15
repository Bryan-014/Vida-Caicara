# Vida Caiçara — relatório da fase 03.5

Data: 13/12/2026. Escopo: identidade pública, HLOD, relevância visual e representação progressiva. A fase 03.6 não foi iniciada. Resultados de execução e pendências abaixo distinguem seleção CPU, renderização no navegador e validação manual.

## A. Estado inicial

A cópia de trabalho continha 75 testes Vitest aprovados, build funcional e a correção `isValid()`/callback de ref para o ciclo de vida Rapier. O build emitia o aviso conhecido de chunk >500 kB. `git status --short` retornou “not a git repository”: a pasta `.git` apresentada ao ambiente não contém metadados utilizáveis. Portanto não foi possível inspecionar branch, diff ou alterações preexistentes pelo Git. Foi preservada uma cópia dos arquivos iniciais em `/tmp/vida-caicara-before`, sem reset/checkout/commit.

README, ARCHITECTURE, GEODATA e auditoria geográfica foram lidos. ROADMAP não estava presente na inspeção inicial; o desenvolvedor o forneceu durante a execução, e seu conteúdo integral foi lido e preservado, com troca da identidade pública e adendo de reconciliação. GAME_DESIGN foi criado a partir dessas decisões, sem inventar campanha definitiva.

O benchmark histórico completo localizado está em ARCHITECTURE, seção 03.4.3: os ensaios por camada mostram custo visual agregado, incluindo edifícios, vias e sombras. Não demonstram edifícios como único gargalo. Matriz física J/K e hardware-alvo permaneciam pendentes. O teste automatizado da regressão WASM passou novamente com StrictMode habilitado.

## B. Identidade

Nome público: Vida Caiçara. Menu, HUD, carregamento, título HTML, mensagens de diagnóstico, README, documentação e metadados npm foram atualizados. Pacote: `vida-caicara`. Não existe manifesto PWA nesta cópia. O diretório raiz e IDs geográficos permaneceram iguais. A chave `caicara-settings` foi mantida; a nova densidade distante recebe padrão em memória ao ler configurações antigas, sem gravação automática nem perda de preferências. Nenhum sistema de progresso existia para migrar.

## C. Arquitetura

Hierarquia com pais de 800 m e folhas urbanas de 100 m, preparada uma vez por setor. Bounds 3D permitem rejeitar grupos inteiros antes da seleção individual. Vias, terreno e áreas continuam na organização espacial anterior. O HLOD possui seleção própria de edifícios, instancing de volumes e proxies agregados. Não houve alteração dos dados geográficos originais nem streaming de arquivos.

## D. Classificação

Normal, relevante, alta relevância e landmark. Alturas `osm:height`, `osm:building:levels` e fallback são distintas. Área líquida, extensão horizontal, volume confiável, tipo e confiança participam da classificação. A importância geográfica/paisagística pode ser atribuída por override. Regras completas e valores em ARCHITECTURE e `HLOD_RULES`.

Confirmados nos arquivos: Praia Central, 2.532 edifícios, 2.530 alturas padrão e duas derivadas de pavimentos; Expandida, 15.027 edifícios, 15.003 alturas padrão, 23 derivadas de pavimentos e uma explícita. A área expandida permanece 62,2482 km². Não foram criadas alturas reais ou landmarks nominados sem evidência.

## E. Níveis e parâmetros

| LOD | Distância base Média | Representação |
|---|---:|---|
| 0 | até 250 m | Extrusão, fachadas, portas/janelas e telhados existentes |
| 1 | até 800 m | Volumes instanciados, sem fachada |
| 2 | até 2.000 m | Somente relevantes ou superiores, sujeitos a pixels |
| 3 | até 5.000 m | Alta relevância/landmarks, volumes mínimos |
| 4 | além de 5.000 m | Ocupação agregada, terreno e áreas |

Qualidade multiplica essas distâncias por 0,7/1/1,2/1,4; alcance sempre limitado pela visibilidade. A projeção usa FOV, resolução de render e distância euclidiana 3D, incluindo altitude relativa à elevação da estrutura. Limiar base de 12 px, histerese de distância ±12% e pixels −20%/+20%. Atualizações a cada 200 ms. Sem transparência em massa. O controle de densidade altera o limiar de pixels; não é porcentagem aleatória de casas.

## F. Recursos

Cache de até 96 lotes detalhados, fila cancelável, no máximo duas construções iniciadas por frame e orçamento de 4 ms entre trabalhos. Um lote síncrono ainda pode ultrapassar 4 ms. Fallback simples permanece enquanto o detalhe aguarda; não há duas representações individuais simultâneas. Instancing compartilha geometria/material para volumes e proxies. Saída do setor libera cache; retirada de lotes libera buffers explicitamente. Os dados preparados completos ainda ficam em RAM; isto não é streaming nem medição de memória em bytes.

## G. Física e frustum

Colliders detalhados estáveis por célula, entrada em 950 m do jogador, saída em 1.030 m. Não dependem de câmera, frustum, LOD, densidade ou visibilidade configurada. Foi corrigido o caminho de montagem inicial atrás da câmera que podia omitir a física. O collider DEM integral e a proteção Rapier `isValid()` permanecem; StrictMode não foi removido. HLOD usa bounds hierárquicos e mantém o culling nativo do Three.js.

## H. Benchmarks comparativos

O histórico e os ensaios desta fase têm condições diferentes: não comparar diretamente seus FPS. O comparador atual usa o renderer visual anterior dentro do mesmo runtime corrigido; não restaura todo o binário antigo. Física e demais camadas são iguais entre os dois modos atuais.

Condições atuais: navegador integrado Chromium, user agent Chrome 156/Linux; canvas CSS 1.280×720, DPR1, Médio, sombras 1.024, visão 6.500 m, FOV58, terceira pessoa, servidor Vite em desenvolvimento, StrictMode, F3 fechado. A janela do navegador pode ser menor que o canvas e mostrar barras de rolagem; 1.280×720 refere-se ao canvas renderizado. CPU/GPU físicos do navegador não foram identificados, portanto não representam uma máquina-alvo certificada. A visão de 6.500 m é igual em ambos os modos e permite testar 3.000 m de altitude sem o limite padrão de 2.800 m ocultar tudo por distância.

Cada captura tem 5 s de aquecimento e 10 s de coleta, três repetições por modo, alvo de 20 janelas de 0,5 s e mínimo de 15. Não houve mudança de parâmetros para atingir a meta de redução. O tempo de início é até a primeira janela de diagnóstico, inclui montagem/coleta e não isola carregamento geográfico. P95 nas tabelas é a média dos P95 por janela, não percentil exato de todos os frames reunidos. Tempos de GPU só aparecem nos dados brutos quando a extensão os fornece.

O primeiro ensaio de solo incluiu execução concorrente de testes na primeira repetição; ele é exploratório e deve ser identificado como tal. Nenhum teste/build deve rodar durante capturas finais. Deslocamento rápido usa controle real de voo a 250 m/s e yaw temporal; o caminho é aproximado e pode variar com cadência/colisão. As posições finais ficam no JSON; não é replay determinístico de trajetória.

Os resultados brutos e a tabela de medições são registrados em `docs/benchmarks/`. A matriz completa A–H em ambos os mapas e testes longos de 20–30 s + 30–60 s continuam recomendados no hardware-alvo. O protocolo curto desta fase não substitui essa validação sustentada.

## I. Estruturas por altitude — seleção CPU

`hlod-selection.json` mede seleção de todas as feições, sem frustum ou renderização: spawn X/Z fixo, Médio, visão 6.500 m, FOV58, 720 px, uma execução de aquecimento e três amostras. A comparação anterior usa distância horizontal às células. As reduções abaixo são de estruturas elegíveis individuais, não FPS, GPU ou objetos efetivamente rasterizados.

| Mapa | AGL | Anterior | HLOD individual | LOD0/1/2/3 | Redução |
|---|---:|---:|---:|---|---:|
| Praia | 2 m | 2532 | 1375 | 221 / 1066 / 88 / 0 | 45.7% |
| Praia | 100 m | 2532 | 1362 | 183 / 1089 / 90 / 0 | 46.2% |
| Praia | 500 m | 2532 | 939 | 0 / 798 / 141 / 0 | 62.9% |
| Praia | 1000 m | 2532 | 369 | 0 / 0 / 369 / 0 | 85.4% |
| Praia | 3000 m | 2532 | 36 | 0 / 0 / 0 / 36 | 98.6% |
| Praia | 5500 m | 2532 | 0 | 0 / 0 / 0 / 0 | 100.0% |
| Expandida | 2 m | 15027 | 1994 | 233 / 1218 / 524 / 19 | 86.7% |
| Expandida | 100 m | 15027 | 1976 | 201 / 1231 / 525 / 19 | 86.9% |
| Expandida | 500 m | 15027 | 1451 | 0 / 850 / 580 / 21 | 90.3% |
| Expandida | 1000 m | 15027 | 689 | 0 / 0 / 665 / 24 | 95.4% |
| Expandida | 3000 m | 15027 | 70 | 0 / 0 / 0 / 70 | 99.5% |
| Expandida | 5500 m | 15027 | 0 | 0 / 0 / 0 / 0 | 100.0% |

## J. Observações visuais

Praia Central abriu no navegador com personagem, cenário, HUD e minimapa após o carregamento. A vista aérea da Faixa Expandida foi observada no comparador. Não foi concluída a validação final de mapa ampliado, demonstração, movimento manual, primeira pessoa e retorno de voo. A conexão de automação falhou com `browser.user is unavailable`; uma reconexão funcionou temporariamente, mas a falha voltou. Não atribuir essa falha da ferramenta ao jogo.

## K. Arquivos

Criados: `src/core/world/Hlod.ts`, `HlodBuildings.tsx`, `HlodResources.ts`, `src/world/overrides.ts`, `tests/hlod.test.ts`, `tools/benchmark/hlod-selection.ts`, `tools/browser/hlod-benchmark.html` e `.tsx`, GAME_DESIGN, este relatório e JSONs em `docs/benchmarks`.

Modificados: GeoWorld, SpatialRendering, GameWorld, runtime, Player, FollowCamera, App, WorldSession, DebugPanel, MobileControls, settings e tipos de configurações; index.html, package.json/package-lock.json; README, ARCHITECTURE, GEODATA e ROADMAP. Alterações textuais de identidade também atingem mensagens de inicialização. Os JSONs geográficos não foram alterados.

## L. Testes

Baseline: 75 testes frontend e build aprovados. Após implementação: 89 testes frontend e 32 testes Python aprovados. Cobertura nova: classificação/proveniência, altitude, pixels/FOV/resolução, histerese, landmarks, hierarquia sem duplicação, cache/fila/descarte, preferências antigas, física independente e pitch em voo. Build final executado separadamente; permanece o aviso de bundle grande.

## M. Limitações e aceite

Implementação entregue para revisão, **fase ainda não aceita integralmente**. Faltam matriz visual completa dos três ambientes, Firefox, mobile físico, trajetos longos, benchmark válido de deslocamento rápido e comparação final de Praia Central. Firefox está instalado no host, mas não foi exposto pelo conector de automação disponível. O ensaio `expanded-fast.json` teve cerca de 1 FPS por limitação de segundo plano e amostragem insuficiente: inválido para conclusões. A tentativa vertical não foi recuperada após falha da ferramenta. Não existe comprovação de ausência de regressões em movimento.

O ensaio exploratório de solo teve testes concorrentes na primeira repetição; seus FPS não sustentam ganho geral. A captura a 3.000 m teve três repetições válidas por modo: anterior 88 draw calls e 44.336 triângulos, HLOD 81 e 17.192; FPS permaneceu aproximadamente 59. Estruturas elegíveis passaram de 5.052 para zero nesse enquadramento específico, com 86 proxies. Isso não significa ausência de landmarks em todo o mapa.

## N. Validação manual

Execute `npm test`, os testes Python indicados em GEODATA e `npm run build`. Abra os três ambientes, caminhe, alterne V, abra M, confira camadas/minimapa e F3. Compare anterior/HLOD na mesma posição; use os botões de altitude e vista vertical. Confirme colisão atrás da câmera, saída do voo ao spawn e remontagem StrictMode. No comparador de desenvolvimento, mantenha o navegador em primeiro plano e aguarde seis capturas; rejeite qualquer repetição com menos de 15 janelas. Registre resolução, preset, posição e hardware. Repita solo, altitude e movimento nos dois mapas sem testes/build concorrentes.

## O. Recomendação para 03.6

Primeiro encerrar as pendências de aceite da 03.5. Depois, mediante autorização, substituir proxies por ocupação rasterizada georreferenciada com tiles/mipmaps e alinhamento ao DEM. Preservar IDs e overrides separados. Não iniciar automaticamente texturização definitiva ou streaming.

## Continuidade visual — 03.12.1 · 14/12/2026

Texturização autorizada e implementada em etapa própria do roadmap, sem encerrar os aceites pendentes deste relatório. Cobertura terrestre está no material do DEM/panorama; oceano, DEM e fontes originais preservados, HLOD e streaming mantidos. Guaratuba recebe ocupação regional generalizada, respeitando oclusão. Validação completa e benchmarks sustentados continuam pendentes. Ver [relatório 03.12.1](PHASE_03_12_1_REPORT.md).
