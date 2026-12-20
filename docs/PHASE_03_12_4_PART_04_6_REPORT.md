# Parte 01.4.6 — streaming incremental e LOD de edificações

Data: 19/12/2026 (America/Sao_Paulo). **Estado: validação local em andamento; aceite do desenvolvedor pendente.** Não liberar 01.5–01.7 nem a Parte 02 com base nesta rodada.

## Auditoria do ciclo anterior

As páginas geográficas fornecem footprints, alturas, elevação e classificação. `IncrementalHlod` agrupa edifícios em folhas de 100 m sob pais de 800 m. O HLOD original selecionava LOD por projeção, distância, relevância e histerese. Só o LOD 0 recebia paredes, telhados e fachadas; LODs 1 e 2 usavam caixas bege instanciadas, e LOD 3 um proxy agregado. A chave do cache próximo continha a lista exata de IDs selecionados. Ao atravessar limiares de LOD, essa lista mudava, gerando outra geometria de todas as edificações próximas do grupo. Cada malha antiga era descartada quando a capacidade de 16 entradas era excedida. A textura de fachada é adquirida por componente; materiais de acabamento são compartilhados por cor/tipo por meio do sistema existente. O custo de amostrar uma textura já residente na GPU é diferente do custo de criar geometria, atualizar buffers e montar malhas; não se deve atribuir o stall à textura sem perfil.

No primeiro voo local, o modo original construiu 523 conjuntos estruturais e descartou 522 em 120 s, apesar de 1.934 acertos de cache. Também ocorreram 268 conclusões de worker, 306 MB transferidos e 4,0 s acumulados de `postMessage`. A telemetria mostra trabalho simultâneo de vias, HLOD, física e streaming. Os eventos instrumentados de publicação React atingiram até 0,8 ms, os de construção de recurso até 10,1 ms e um evento de seleção/preparação territorial 44,7 ms. O maior frame foi 895,7 ms. A instrumentação não cobre integralmente `JSON.parse`, commits React, upload GPU ou coleta de lixo e **não atribui causalidade a cada frame longo**.

## Arquitetura incremental

- A camada estrutural usa o footprint real, paredes, telhados, elevação e cores já calculadas por `buildingDisplayColor(tipo, ID)`. Uma chave de conteúdo combina o grupo de 100 m e os atributos que alteram essa geometria; ela permanece igual ao mudar entre LOD 0 e 1 e muda quando os dados de origem mudam. O cache estrutural comporta 24 grupos. Uma caixa colorida mantém o volume enquanto a estrutura é preparada; o proxy distante usa a cor predominante e os limites das feições representadas.
- A camada de detalhes contém as matrizes de janelas e portas, com cache independente de 48 grupos, preparação coordenada pelo `PreparationBudget` e descarte próprio. LOD 0 usa todas as janelas; LOD 1 usa uma a cada quatro e todas as portas. A seleção visual pode variar sem gerar novamente as matrizes do grupo. LOD 2 usa volume colorido sem pequenos detalhes, LOD 3 agrega a paleta predominante; a cobertura territorial panorâmica continua no subsistema raster existente.
- `instanceColor` fornece cor por edifício nos volumes intermediários. Paredes e telhados compartilham materiais por cor/acabamento. O modo **Somente estrutura** do F3 não solicita nem integra detalhes e omite as texturas de acabamento; os colliders físicos continuam independentes do controle visual. Os três modos do F3 são locais à sessão.
- A demanda estrutural é ordenada por proximidade e limitada à capacidade do cache. Uma reserva geométrica real precisa ser obtida antes de publicar a malha. A seleção HLOD usa assinaturas numéricas no lugar de concatenar milhares de IDs a cada atualização. A derivação de árvores e a partição espacial da célula ignoram publicações de outras categorias, evitando recomposição incidental em mudanças de edifícios, vias ou DEM sem dependência real.

Há limites: uma tarefa de geometria ou integração continua indivisível dentro do orçamento por frame; o cache de estruturas é limitado por número de grupos, não por bytes; a saída dos workers viários ainda atravessa cópia/inicialização de buffers e montagem Three. A nova representação reduz reconstrução HLOD, mas não resolve sozinha todo o streaming territorial.

## Piloto offline Python

`tools/geo-pipeline/pilot_building_structure.py` codifica **uma** página real (`6_41_buildings.json`) num formato experimental `VCBS1` com posições float32, altura/elevação, paleta determinística, forma do telhado e anéis. O teste de ida e volta valida coordenadas dentro de 0,003 m, preservando escala 1:1. Foram 1.819 edifícios, 8.233 vértices e 65 grupos de 100 m: JSON de 523.900 bytes, binário de 176.079 bytes, zlib de 96.629 bytes (81,6% menor que o JSON); execução local 100,47 ms incluindo validação. [Resumo do piloto](benchmarks/phase03-12-4-part04-6/6_41_buildings.vbs.z.json) e [amostra compactada](benchmarks/phase03-12-4-part04-6/6_41_buildings.vbs.z). O formato **não é consumido pelo jogo**; ainda faltam teste de decode/integridade no navegador, compatibilidade de todas as feições, custo de download/parse e comparação no hardware alvo antes de migrar o pipeline inteiro.

| Abordagem | Trabalho durante o jogo | Custo/limite |
|---|---|---|
| Runtime atual | Seleção HLOD, geometria básica, detalhes e integração Three/GPU | Pouco armazenamento adicional, trabalho síncrono restante |
| Web Workers atuais | Vias e preparação territorial paralelas | Transferência, fila e integração no thread principal ainda custam tempo |
| Python offline experimental | Footprints normalizados, paleta e índices pré-codificados | Arquivo adicional e necessidade de decoder/versão; benefício de FPS ainda não medido |

## Benchmarks locais

Os ensaios usam navegador Chromium local, AMD Radeon Graphics, 12 threads, Ultra, DPR 1, 928×1020, mapa `litoral-conectado`, voo baixo a partir de aproximadamente 44–52 m AGL. O mesmo trajeto reto atravessa células em direção ao sul; pequenas diferenças de spawn e timing produzem distância diferente. A referência do desenvolvedor (4,4 FPS, 227,3 ms de média, P95 1.292,9 ms, P99 1.344,5 ms, 74,7 draw calls e 622.245 triângulos) foi capturada em outro ambiente e **não serve para calcular ganho percentual local**. Os JSONs locais contêm timestamps e amostras por segundo.

| Voo baixo 120 s | Original | Incremental inicial | Incremental após cache estável |
|---|---:|---:|---:|
| Frames / FPS | 1.933 / 16,10 | 2.326 / 19,38 | 2.278 / 18,98 |
| Frametime médio / P95 / P99 | 62,15 / 129,4 / 780,2 ms | 51,62 / 84,8 / 664,8 ms | 52,7 / 90,6 / 678,1 ms |
| Stalls >250 ms / máximo | 80 / 895,7 ms | 78 / 852,2 ms | 77 / 814,4 ms |
| Draw calls / triângulos | 54 / 581.416 | 54,26 / 578.738 | 55 / 582.284 |
| Deslocamento | 2.688 m | 2.821 m | 2.817 m |
| Construções / descartes estruturais | 523 / 522 | 125 / 125 | 117 / 117 |
| Construções / descartes de detalhe | 0 / 0 | 1.092 / 1.074 | 111 / 89 |
| Hits estrutura / detalhes | 1.934 / 0 | 6.123 / 5.321 | 5.736 / 5.480 |
| Heap JS inicial / final / pico | 329 / 539 / 626 MiB | 238 / 385 / 682 MiB | 440 / 493 / 652 MiB |
| Preparação HLOD / matrizes, acumulada no trecho | 361,2 / 437,1 ms | 386,9 / 357,3 ms | 186,3 / 341,4 ms |

A primeira versão incremental reduziu a reconstrução estrutural, porém a chave de detalhes incluía os IDs selecionados por LOD e gerou 1.092 preparações. Após esse diagnóstico, a chave de detalhes passou a identificar somente o grupo estrutural, com seleção de matrizes por edifício. A nova medição caiu para 111 preparações, mas a diferença de FPS/P95 em relação ao incremental inicial ficou dentro da variação desta execução e os picos >250 ms persistiram. A comparação local original→incremental sugere benefício de fluidez, **sem demonstrar eliminação dos stalls**. [Voo original bruto](benchmarks/phase03-12-4-part04-6/flight-original.json), [primeira medição incremental](benchmarks/phase03-12-4-part04-6/flight-incremental.json) e [medição após cache estável](benchmarks/phase03-12-4-part04-6/flight-incremental-stable-details.json).

O ensaio prolongado incremental percorreu **8.139 m em 300,00 s**, válido pelo limite de deslocamento. Foram 11.839 frames, 39,46 FPS, média 25,34 ms, P95 45,9 ms, P99 112,5 ms, máximo 694,2 ms e **110 frames >250 ms**. O trajeto avançou de Z −3.843 a −11.982 m e entrou numa faixa territorial menos densa: 24 draw calls e 500.767 triângulos médios, apenas 4 construções estruturais e 4 de detalhe no trecho. Mesmo assim, os workers concluíram 754 jobs, com 26,2 s de CPU acumulada, 436 MB transferidos e 8,55 s de `postMessage`; esses totais são distribuídos pelos cinco minutos e não atribuem os 110 picos a um job específico. O heap JS passou de 296 a 274 MiB, com pico de 613 MiB; geometrias residentes 355→333, texturas 14→16, colliders 81→8. Não há crescimento líquido de heap nesse percurso, embora o pico e as pausas ainda mereçam perfil de GC/GPU. [JSON de cinco minutos](benchmarks/phase03-12-4-part04-6/long-flight-incremental.json) e [captura intermediária](benchmarks/phase03-12-4-part04-6/long-flight-midpoint.jpg).

As contagens de geometrias e texturas acima são **residência no início/fim**, não quantidade de buffers ou texturas criados e descartados. O cache HLOD conta builds, hits e descartes de suas camadas, mas o renderer não expõe nesta captura um histórico completo de uploads de buffers/texturas à GPU. Não há base para declarar economia de VRAM ou custo de upload por LOD.

Os stalls >250 ms dos dois voos de 120 s tiveram separação mediana aproximada de 1,1 s. A publicação territorial não física tem cadência de até 1 s, de modo que commits React/integração posteriores são uma hipótese, **não uma causa comprovada**: os eventos de publicação instrumentados medem só a chamada registrada, e correlações por segundo entre stalls e construções HLOD/jobs de worker foram fracas. Um perfil de Long Tasks, React commit, GC e upload GPU no equipamento alvo é necessário antes de alterar drasticamente a agenda de streaming. A prioridade de páginas de terreno/física, previsão por trajetória, histerese, cancelamento obsoleto, workers reutilizáveis e limite de admissão existentes foram preservados. O modo estrutural suspendeu a preparação de fachadas: após selecionar Somente estrutura, construções de detalhe ficaram em 141 enquanto descartes subiram de 93 para 141.

## Inspeção visual e ruído branco

No mesmo enquadramento urbano, [original](benchmarks/phase03-12-4-part04-6/original-urban.jpg) e [incremental](benchmarks/phase03-12-4-part04-6/incremental-urban.jpg) preservam parede, telhado, cor e fachada próximos; [somente estrutura](benchmarks/phase03-12-4-part04-6/structure-only-urban.jpg) retira janelas e portas como previsto. A captura estática [base](benchmarks/phase03-12-4-part04-6/speckles-base.jpg), [sem sombras](benchmarks/phase03-12-4-part04-6/speckles-no-shadows.jpg), [sem vias](benchmarks/phase03-12-4-part04-6/speckles-no-roads.jpg) e [DPR 0,5](benchmarks/phase03-12-4-part04-6/speckles-dpr-half.jpg) manteve posição, câmera e viewport CSS; somente uma opção visual mudou por vez. O pontilhado denunciado pelo desenvolvedor não apareceu com nitidez suficiente nessa posição para concluir se vem de aliasing, z-fighting ou depth buffer. A remoção de vias revela o piso inferior, mas não isola um defeito branco reproduzível. Não foi adotado aumento de DPR como correção.

## Verificação e pendências

`npm test`: 206/206; `npm run build`: aprovado (aviso preexistente de chunk grande); `.venv-geo/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'`: 42/42; `git diff --check`: aprovado. O piloto Python validou a página sem modificar as páginas do jogo. Caminhada, condução, retorno a uma área visitada e os três modos em cada percurso não tiveram uma matriz A/B temporizada nesta rodada; a inspeção visual urbana e o modo estrutural foram verificados, mas seus números não substituem esses ensaios. Ainda falta validar a melhoria no hardware/viewport do desenvolvedor e identificar a causa dos picos e do ruído branco. A Parte 01.4 segue aberta.
