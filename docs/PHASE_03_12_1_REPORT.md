# 03.12.1 — Materiais terrestres e refinamento visual

Data: 14/12/2026. **Implementação disponível; aceite visual e desempenho sustentado pendentes.** Autorização explícita para avançar apesar das pendências da Fase 04 territorial. Esta entrega usa a numeração oficial 03.12.1 do ROADMAP 1.3; os relatórios PHASE_04 e 04.x conservam seus identificadores. Controles, instaladores e gameplay não foram iniciados.

## Diagnóstico

`GeoArea` triangulava polígonos verdes por seus contornos e amostrava o DEM apenas nos vértices, acrescentando 0,025 m. Triângulos extensos não acompanham as facetas intermediárias do relevo e podem cruzar ou pairar sobre encostas. O offset sozinho não corrige isso. A renderização dessas geometrias foi retirada; as árvores instanciadas próximas permanecem. Nenhuma captura de referência estava presente além do texto anexado, portanto o diagnóstico deriva do código e da inspeção local, não de comparação com as capturas mencionadas no pedido.

O panorama tinha somente cores por altitude, diferentes das cores do terreno detalhado. Não existia manifesto de raster urbano para `litoral-conectado`; os proxies e edifícios residiam dentro do alcance local. Guaratuba fica a aproximadamente 7.873 m do spawn de Matinhos, além desse alcance. Agora a ocupação derivada dos footprints integra o material regional, independentemente das páginas de edifícios residentes.

A auditoria reproduzível `audit_surface_visibility.py` compara as cinco regiões a partir de Matinhos e também com observador a 5 km ao sul de cada destino, nas mesmas altitudes AGL. O DSM grosseiro indica cerca de 177,6 m de relevo acima do raio entre observador a 2 m AGL em Matinhos e alvo central de Guaratuba a 10 m AGL. Isso indica **obstrução natural potencial**, não prova que toda a cidade esteja oculta. O resultado não inclui curvatura da Terra, refração, oclusão de edifícios nem teste GPU. A nova cobertura conserva depth test e não torna cidades visíveis através de montanhas. Resultados: `benchmarks/phase03-12-1-visibility.json`.

Na inspeção também foram identificados e corrigidos dois problemas auxiliares: o botão F3 “Olhar para baixo” usava o sinal da primeira pessoa em terceira pessoa; e a reconciliação dos colisores podia reter uma instância antiga e acrescentar outra de mesmo ID após recarga de DEM. Agora os blocos ativos são reconciliados pelos IDs desejados, conservando uma única instância atual por ID. Não se alterou a geometria física.

## Implementação

`SurfaceMaterials.tsx` centraliza máscara de albedo georreferenciada, detalhe repetível determinístico, variação de escala ampla e mistura discreta de rocha por inclinação. A classificação principal vem dos polígonos, não da altitude. O shader usa coordenadas métricas mundiais X/−Z; blocos DEM, recorte costeiro e ambos os LODs do panorama consultam a mesma imagem. Não acrescenta vértices, deslocamentos nem colliders. A iluminação do DEM continua sendo MeshStandardMaterial; o panorama conserva o shader atmosférico existente. A equivalência fotométrica exata entre esses dois caminhos ainda exige revisão visual.

Paleta: grama, terra, areia seca/molhada, rocha, floresta, vegetação tipo restinga, manguezal, vegetação úmida, ocupação urbana e pavimento. Floresta é representada por cor e variação espacial, sem exigir árvores 3D distantes. O detalhe perde intensidade entre 70 e 320 m; as frequências amplas permanecem discretas. Mipmaps e filtragem linear reduzem ruído. Não há normal map obrigatório nem nova dependência.

`FinishMaterial` compartilha materiais por acabamento/cor entre células: pintura, concreto, tijolo estilizado, telha cerâmica, metal, cobertura plana, vidro, fachada comercial, industrial e via. A aplicação usa as paletas/classificações existentes; a escolha de tijolo pela variante de paleta é artística, não uma tag medida. Vidros, janelas, portas e telhados existentes foram preservados. Materiais próximos recebem microvariação em metros, atenuada entre 25 e 100 m. HLOD médio/distante mantém volumes simples e cores agregadas. Não há material por edifício, promessa de fachada real nem novas geometrias de trânsito.

`raster_tiles.py` agora gera apenas ocupação urbana/vias/recorte de água. A vegetação foi removida desse overlay e os recursos dos dois recortes de Matinhos foram regenerados: ela é responsabilidade da cobertura no DEM. Raster urbano local, histerese, cache e fallback de proxies continuam existentes. O panorama regional acrescenta ocupação generalizada; não requer carregar todas as construções.

## Pipeline, fontes e precisão

Executar offline, com as dependências geográficas já instaladas:

```sh
.venv-geo/bin/python tools/geo-pipeline/surface_cover.py
.venv-geo/bin/python tools/geo-pipeline/audit_surface_visibility.py
.venv-geo/bin/python tools/geo-pipeline/raster_tiles.py public/maps/sectors/matinhos-praia-central.json public/maps/raster/matinhos-praia-central
.venv-geo/bin/python tools/geo-pipeline/raster_tiles.py public/maps/sectors/matinhos-urbano-expandido.json public/maps/raster/matinhos-urbano-expandido
```

Entradas: bases e páginas de streaming existentes, além da vegetação generalizada do atlas regional. Saídas novas: `public/maps/surfaces/<setor>/{manifest.json,<resolução>.png}`. Cada manifesto registra origem, bounds, EPSG:31982, paleta, licença, classes de origem e SHA-256 das entradas. Os PNGs têm orientação norte no topo; o georreferenciamento está no manifesto, não em metadados do PNG. Coordenadas em metros e origem [746096.464, 7141176.729] preservadas. DEM, costa, snapshots e JSONs geográficos de origem não foram regravados.

Fontes já presentes: OSM/ODbL e Microsoft Global ML Building Footprints/CDLA Permissive 2.0. DEM Copernicus existente continua responsável pelo relevo. Detalhe repetível e acabamentos foram produzidos por código do projeto. Nenhuma imagem proprietária, captura de satélite, download adicional ou serviço externo foi usado.

Estimativas explícitas: buffer de 12 m ao redor de footprints para ocupação regional; `scrub` usa aparência de restinga sem confirmar o habitat; `wetland` usa vegetação úmida sem afirmar manguezal; faixa molhada é somente a interseção da praia mapeada com 12 m da borda marítima, sem maré. Ausência de classe produz solo neutro, nunca praia automaticamente. Rocha por inclinação é acabamento visual, não levantamento geológico.

## Presets e recursos

| Preset | Detalhe repetível | Máscara regional | Máscara recortes locais | Reserva estimada regional com mipmaps |
|---|---:|---:|---:|---:|
| Baixo | 256 | 1024 | 512 | 5,7 MiB |
| Médio | 512 | 2048 | 1024 | 22,7 MiB |
| Alto | 1024 | 4096 | 2048 | 90,7 MiB |
| Ultra | 1024 | 4096 | 2048 | 90,7 MiB |

A máscara 4096 representa dezenas de quilômetros; não é uma textura repetível 4K. Alto/Ultra usam o mesmo teto para limitar custo. São duas texturas compartilhadas por setor/preset, incluídas na reserva fixa já existente de oito texturas da cena. Durante troca de preset pode haver sobreposição transitória até liberar o recurso anterior. Os valores são estimativas RGBA8 com mipmaps, não leitura de VRAM ou heap. A resolução métrica é a extensão do manifesto dividida pelos pixels: feições estreitas podem desaparecer ou misturar no Baixo. Não se promete areia molhada de 12 m legível em todas as máscaras regionais.

Carregamento assíncrono com AbortController; callbacks tardios de textura são descartados pelo carregador existente. Contagem de referências compartilha terreno/panorama e libera texturas/detalhe após o último consumidor; o descarte em microtask tolera o replay de efeitos do StrictMode. O material é criado no effect, não no render. Fallback neutro mantém o terreno visível enquanto a máscara carrega ou falha. Dados CPU da textura procedural permanecem disponíveis para restauração pelo renderer; perda/restauração de contexto real ainda não foi ensaiada. KTX2/Basis não foi introduzido: os PNGs são pequenos em disco, faltam medição de benefício de VRAM e transcodificador instalado; isso não significa que PNG comprima a textura na GPU.

## Diagnóstico e validação

F3: materiais novos/cores anteriores, máscara sem microdetalhe, cobertura territorial, texturas residentes, estimativa de bytes, materiais terrestres e tempo CPU de criação do detalhe. Os controles existentes fornecem LOD, bounds DEM/células, draw calls, triângulos e profiling. “Cores anteriores” compara o material; não recria as geometrias verdes problemáticas. A contagem de materiais é do subsistema, não consulta total de materiais GPU. Não há seleção de classe por raycast nem grade de tiles de máscara: cada setor usa uma imagem contínua.

O navegador local carregou Litoral conectado, material, duas texturas e acabamentos, com inspeção de solo e acionamento de voo a 500 m. Um erro inicial de concatenação do shader foi detectado no console e corrigido. A sessão sofreu throttling, pausas próximas de 1 FPS e timeout do controle; não é benchmark nem aceite visual. Alterações durante HMR também invalidam comparações. A matriz completa abaixo permanece pendente.

Testes adicionados: classificação sem inventar habitat, máscaras determinísticas, buracos, alinhamento de recortes, prioridade da areia molhada, fallback, resolução por preset, UVs compartilhadas, detalhe repetível, compartilhamento/descarte e replay equivalente a StrictMode. Testes existentes continuam verificando oceano, ilhas, recorte, terreno, física, voo, HLOD e streaming. Contagens finais estão na seção de verificação ao final deste relatório.

## Benchmarks

Históricos preservados em `docs/benchmarks`; resultados antigos afetados por suspensão continuam inválidos. O ensaio `tools/benchmark/surface-materials.ts` mede somente criação CPU das texturas repetíveis e calcula memória; não compara FPS. O estado anterior tinha custo zero de criação dessas duas novas texturas, mas também tinha polígonos verdes adicionais. Sem execução histórica equivalente, não é possível quantificar ganho líquido.

A página `/tools/browser/surface-benchmark.html` compara cores anteriores/novas no mesmo motor: viewport 1280×720, DPR1, Médio, visibilidade 6500 m, três repetições por condição, 30 s de aquecimento + 60 s de coleta. Rejeita menos de 100 janelas, aba oculta e teleporte não concluído. Registra FPS, frametime, média de P95 por janela (não P95 global), chamadas, triângulos, bytes estimados e preparação de teleporte. Não executar build, testes ou regeneração durante captura. A comparação desliga só o material terrestre; não equivale a restaurar todo o estado anterior nem mede isoladamente os acabamentos prediais. Não foi produzida captura sustentada válida nesta execução.

## Roteiro de aceite manual e limites

1. Iniciar o servidor e selecionar Litoral conectado. Em cada preset, abrir F3, conferir chegada das duas texturas e alternar materiais/máscara. Voltar ao menu e trocar preset/setor repetidamente, verificando estabilização de contagens e ausência de erros de shader.
2. Visitar Matinhos central, Caiobá/orla, Guaratuba, Pontal, Paranaguá/porto, Ilha do Mel, Serra, floresta, vegetação úmida, praia e vias inclinadas. Usar primeira/terceira pessoa, caminhada, voo e teleporte de ida/retorno.
3. Inspecionar solo e 100/500/1000/3000/5500 m AGL, olhando horizonte, para baixo e girando 360°. Conferir ausência de superfícies verdes sobrepostas, costa/ilhas, continuidade do oceano, transições DEM/panorama e persistência da vegetação ao descarregar páginas.
4. Comparar Guaratuba e as demais regiões sob mesma distância/orientação/altitude e também a partir de Matinhos; conservar obstrução geográfica. Verificar massas urbanas, sem exigir edifícios individuais fora do alcance de detalhe.
5. Executar captura sustentada em primeiro plano, no hardware limitado alvo, sem tarefas concorrentes. Registrar erros, pose, preset e imagem. Repetir em mobile/WebView e após perda/restauração de contexto antes de afirmar compatibilidade validada.

Limites conhecidos: máscara regional generalizada, transição fotométrica entre shader panorâmico e iluminação local ainda sem aceite; sem normal maps, fachadas específicas, classificação ecológica adicional, compressão GPU ou detalhes vegetais novos; DSM não é DTM. O aspecto de material é estilizado e precisa do aceite do desenvolvedor para ser considerado definitivo. A Fase 04 mantém suas pendências anteriores.

## Arquivos e continuidade

Runtime: `SurfaceMaterials.tsx`, `GeoWorld.tsx`, `RegionalPanorama.tsx`, `HlodBuildings.tsx`, `input/runtime.ts`, `DebugPanel.tsx`. Pipeline: `surface_cover.py`, `audit_surface_visibility.py`, `raster_tiles.py`; recursos em `public/maps/surfaces` e rasters locais regenerados. Testes: `surface-materials.test.ts`, `test_surface_cover.py`. Ferramentas: `surface-materials.ts`, `surface-benchmark.html/tsx`. Documentação principal e relatórios territoriais receberam nota de continuidade.

Próxima unidade: concluir matriz visual, ajustar resolução/iluminação onde houver evidência e obter benchmark sustentado; só então avaliar aceite da 03.12.1 e as pendências territoriais. A 03.13 não foi iniciada. Esta cópia não possui metadados Git utilizáveis (`git status` retorna que não é repositório); não houve commit nem comparação confiável com HEAD.

## Verificação final

- Frontend: **146 testes aprovados**, 26 arquivos (`npm test`).
- Python: **41 testes aprovados** (`.venv-geo/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'`).
- Build final aprovado; permanece o aviso preexistente de chunk maior que 500 kB.
- Após recarga completa, nenhum erro no console consultado; duas texturas da cobertura residentes. Inspeção aérea em Matinhos a 500 e 3000 m AGL, com terreno, ocupação e costa visíveis. Captura: [Matinhos a 3000 m](benchmarks/phase03-12-1-matinhos-3000m.jpg). Não substitui a matriz regional e multiplataforma.
- Ensaio CPU sem testes/build concorrentes: criação média do detalhe 0,577 ms (Baixo), 2,751 ms (Médio), 6,450 ms (Alto), 5,739 ms (Ultra); P95 1,735/6,746/7,756/13,534 ms. Alto/Ultra geram a mesma resolução, e a diferença é variação da amostra/JIT. Dez amostras, um aquecimento; o job síncrono de criação pode exceder 4 ms nos presets superiores. [Dados brutos](benchmarks/phase03-12-1-material-cpu.json).
- Os hashes das entradas declaradas pelos três manifestos foram reconferidos após a geração; fontes preservadas.

O print evidencia também a generalização das bordas da cobertura em Médio; feições estreitas e a transição fotométrica precisam do aceite visual. Não há resultado sustentado válido de FPS/P95 nem declaração de aceite integral.
