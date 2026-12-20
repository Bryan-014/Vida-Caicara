# Hotfix da Parte 01.4 — carregamento do mundo

Data: 17/12/2026. Escopo: regressão `can't access property "map", prepared is undefined`.

## Causa raiz

Em `GeoWorld.tsx`, o callback enviado a `usePreparedResource` executava `prepared!.map(...)`. Na primeira renderização `prepared` é indefinido enquanto o worker calcula as ruas. A mesma chamada do hook recebia `enabled=false`, mas esse sinal vinha da renderização mais recente, enquanto a tarefa guardada em `useEffect` ainda podia conter o callback anterior. O primeiro frame após a resposta podia executar uma função que havia capturado `prepared=undefined`. `FirstWorldFrame` também anunciava `Mundo pronto` após dois frames sem aguardar a geometria ou os colliders essenciais.

## Correção

`GeoWorld.tsx` monta `ReadyRoads` somente quando há resultado do worker; assim, o callback de integração só existe com buffers preparados. `usePreparedResource` sincroniza a tarefa em `useLayoutEffect` e armazena o sinal de ativação na própria tarefa. O pool valida tipos, comprimento e finitude dos buffers retornados. Falha de worker é exibida pela barreira de erros; não há publicação de malha inválida. Respostas canceladas continuam descartadas.

A prontidão inicial agora exige estrada integrada na célula do jogador, DEM físico, colliders territoriais e gate de entrada liberado. O estado `roadReady` é removido ao desmontar ou reconstruir a malha. A barreira mostra stack e componente no desenvolvimento e permite copiar um relatório com etapa, mapa, célula, estado do streaming e prontidão física. O botão existe também no build de produção, mas o stack técnico só aparece na página em desenvolvimento.

## Validação

A regressão foi reproduzida pelo relato do Firefox. O teste `prepared-resource-lifecycle.test.tsx` verifica a sequência indefinido → resultado sob StrictMode; `world-worker.test.ts` inclui rejeição de buffers inválidos. O litoral conectado abriu no navegador integrado em desenvolvimento (porta 5175) e no preview do build de produção (porta 5180). No desenvolvimento, a captura mostrou personagem, estrada, edifícios e F3 após o carregamento; no preview de produção, a tela de carregamento desapareceu e o HUD do litoral conectado apareceu. O teste automatizado não usou Firefox e não cobriu condução, voo, teleporte ou retorno ao menu nesta rodada.

Na verificação final: 192/192 testes TypeScript, 42/42 testes Python e build de produção passaram. O aviso de chunk grande continua. A arquitetura de workers, buffers transferíveis, cancelamento, streaming preditivo, colliders em lotes e métricas F3 foi preservada. Nenhum dado geográfico nem física veicular mudou.

## Estado

O hotfix da exceção inicial foi validado em Chromium integrado e build de produção. A aprovação manual no Firefox e os percursos prolongados continuam pendentes. A Parte 01.4 permanece aberta; Partes 01.5–01.7 e Parte 02 seguem bloqueadas.
