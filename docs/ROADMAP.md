# Vida Caiçara — Roadmap mestre e especificação do projeto
Versão: 1.3 · 13/12/2026
Status: planejamento consolidado para orientar o Codex
Prioridade atual: validar a texturização 03.12.1 autorizada em 14/12/2026, preservando as pendências territoriais; controles e builds continuam planejados.
Histórico da versão 1.1: ampliação da fase 07 para acesso remoto pela internet em sessões hospedadas pelo jogador, preservando a fase 12 de RP online dedicado. Nenhuma mudança na prioridade atual.
Histórico da versão 1.2: inclusão da fase 03.13 para builds PC e MOBILE, preservando a versão web e a prioridade atual de HLOD, texturas e streaming.
Histórico da versão 1.3: reconciliação do checkpoint territorial, inclusão da texturização definitiva antes dos controles, modo paisagem, gamepads e builds instaláveis PC/MOBILE na mesma etapa multiplataforma.


## 1. Finalidade e instruções ao Codex
Este documento consolida a visão, as decisões de produto, o estado conhecido e as fases futuras do Vida Caiçara. Deve servir como referência permanente do repositório, preferencialmente em docs/ROADMAP.md, complementando README.md, docs/ARCHITECTURE.md e um futuro docs/GAME_DESIGN.md.
Ao receber este documento, inspecione o repositório, o estado do Git, as alterações pendentes e os relatórios existentes. Retome o checkpoint parcial documentado em PHASE_04_REPORT.md, sem apagar trabalho válido. Não implemente todo o roadmap em uma única execução. Atualize a documentação, identifique a fase efetivamente em andamento e execute somente o escopo autorizado pelo usuário. Não trate propostas de parâmetros como requisitos imutáveis.
Classificação: Concluído = implementação relatada, não necessariamente validada em todos os dispositivos; Em andamento = trabalho ainda não confirmado como terminado; Planejado = não implementar automaticamente. Este documento foi elaborado a partir das decisões e relatórios compartilhados na conversa, sem inspeção direta do repositório. Divergências devem ser registradas e verificadas, não ocultadas.

## 2. Visão do produto
Vida Caiçara é um jogo 3D de mundo aberto, simulação de vida e RPG, com estética low-poly e território inspirado no litoral real do Paraná. O jogador poderá explorar, trabalhar, dirigir, navegar, voar, socializar, adquirir bens e construir sua própria trajetória. Atividades legítimas e ilícitas fictícias coexistem, sem obrigar o jogador a participar de combate.
- Desktop e mobile desde a fundação; teclado/mouse, toque e gamepads. Distribuição web, PC instalável e Android instalável a partir da mesma base de código; Linux, macOS e iOS como alvos posteriores sujeitos a validação.
- Câmeras em primeira e terceira pessoa; personagem personalizável.
- Escala geográfica 1:1: uma unidade de mundo equivale a um metro; distâncias reais, sem compressão entre cidades.
- Continente contínuo, sem telas de carregamento entre regiões; ilhas acessíveis por meios apropriados.
- Estética estilizada e reconhecível, não reconstrução fotorrealista obrigatória.
- Jogabilidade offline e multiplayer; não exigir conexão externa para jogar offline.
- Organizações criminosas, personagens narrativos e comunicações policiais são fictícios; não associar pessoas ou estabelecimentos reais a crimes inventados.

### 2.1 Modos de jogo

| Modo | Proposta |
|---|---|
| Sandbox offline | Liberdade de exploração, NPCs, economia, profissões, propriedades e atividades dinâmicas. |
| História | Campanha própria, protagonista e personagens fictícios, missões, capítulos e desbloqueio progressivo de regiões. |
| LAN e online hospedado pelo jogador | Sessão cooperativa em computador anfitrião, acessível pela rede local ou, mediante configuração explícita, pela internet; inicialmente exploração e veículos. |
| RP online | Servidores dedicados, comunidade, economia persistente, profissões, eventos e administração. |
Compartilhar motor, mapa, controles, física, veículos, regras de economia e sistemas de interação. Manter progresso, inventários, dinheiro e salvamentos independentes por modo e por servidor. Não transportar vantagens de depuração ou progresso offline para servidores públicos.

## 3. Território e fidelidade geográfica
Cobrir a faixa urbana de Guaratuba, Matinhos/Caiobá, Pontal do Paraná (incluindo seus balneários), Paranaguá e porto; Ilha do Mel, Ilha das Peças e demais ilhas próximas relevantes; baías de Guaratuba e Paranaguá, oceano adjacente e Serra do Mar, incluindo florestas, manguezais, praias, rios e acessos rodoviários. Incluir as ilhas oceânicas indicadas pelo usuário nas referências do Google Earth, provavelmente Currais e Itacolomi, com identificação e coordenadas a confirmar antes da extração. Definir limites exatos e extensão marítima por manifesto geográfico versionado; não confundir cobertura visual com área integralmente jogável.
Preservar pontes (inclusive a de Guaratuba), viadutos, túneis, cruzamentos em níveis diferentes, rodovias, estruturas portuárias e pontos turísticos. Na Ilha do Mel, priorizar circulação a pé e bicicleta onde permitido, sem tráfego motorizado convencional. Respeitar restrições locais de acesso quando modeladas; separar exploração fictícia de permissões reais.
Fontes: OpenStreetMap (ODbL), Microsoft Global ML Building Footprints (CDLA Permissive 2.0, verificar edição), Copernicus DEM GLO-30 e outras fontes públicas compatíveis. Avaliar MapBiomas ou dados abertos de cobertura do solo e batimetria quando necessário. Registrar fonte, licença, versão, data, atribuição, qualidade e estimativas. Não extrair imagens do Google Earth para distribuir como textura sem autorização. Usar as imagens fornecidas como referência de extensão e aparência.

## 4. Estado conhecido — resumo do que já foi implementado

| Fase | Estado e entregas |
|---|---|
| 01 | Concluído: menus, créditos, configurações, cena costeira, personagem, movimento, corrida, pulo, câmeras, pausa e toque. |
| 02 | Concluído: humanoide procedural, animações, aceleração/desaceleração, coyote time, cenário low-poly e carregamento sob demanda da cena. Correção de pitch da câmera. |
| 03 | Concluído: pipeline Python/OSM, contrato MapSector, projeção EPSG:31982, vias, edifícios, áreas verdes, água e POIs. |
| 03.1 | Concluído: minimapa, mapa SVG ampliado, zoom, camadas, orientação, painel F3 e voo livre com velocidade ajustável. |
| 03.2 | Concluído: materiais, telhados, detalhes instanciados, vegetação, DEM real e vias ajustadas às facetas do terreno. |
| 03.3 | Concluído: expansão de Matinhos, integração de footprints Microsoft, deduplicação e recuperação de queda abaixo do terreno. |
| 03.4–03.4.2 | Implementado: células de 800 m, LOD, distância de visão, frustum culling, colisões independentes, métricas F3, descarte de recursos e redução de duplicação de geometria. Ganho sustentado de FPS não comprovado. |
| 03.4.3 | Implementado: profiling documentado em ARCHITECTURE, com limitações de hardware e validação. |

| Fase | Estado atualizado |
|---|---|
| 03.5 | HLOD e identidade Vida Caiçara implementados; aceite pendente. |
| 03.6 | Rasterização territorial e teleporte debug existentes; aceite integral não comprovado. |
| Fase 04 (relatórios de execução) | Checkpoint parcial: streaming local, água, mapa e teleporte; nenhuma das cinco subetapas integralmente aceita. |


### 4.1 Dados e limitações atuais
- Praia Central: 3,20 km², 605 vias, 2.532 edifícios, 11 áreas verdes, 9 feições de água e 71 POIs.
- Faixa Urbana Expandida: 62,25 km², 2.914 vias, 15.027 edifícios, 128 áreas verdes, 92 feições de água e 172 POIs; DEM 241 × 301, aproximadamente 30 m, elevação 0–449,2 m.
- Mapas atuais são alternativas sobrepostas, com piloto de streaming por categoria, ainda sem continuidade intermunicipal. O oceano ainda não possui polígono válido no extrato conhecido.
- Muitos edifícios têm alturas estimadas; DEM é DSM, não levantamento preciso de solo. Pontes e calçadas ainda exigem tratamento específico.
- Faixa expandida apresentou aproximadamente 4–7 FPS em amostras posteriores de navegador automatizado; Praia Central 31–52 FPS. Não são benchmarks controlados de hardware-alvo. Frustum celular reduziu candidatos visuais, mas draw calls e FPS pouco mudaram.
- Último checkpoint: 109 testes frontend, 36 Python e build aprovados; aviso de chunk GameWorld acima de 500 kB. No spawn Expandida/Baixo, 50 de 154 páginas residentes, 7.915 de 15.027 edifícios residentes; não equivale a medição real de RAM/GPU. Benchmarks sustentados inválidos por limitação da automação. Não há validação completa em mobile físico.

## 5. Arquitetura e princípios técnicos
Stack atual: React, TypeScript, Vite, Three.js, React Three Fiber, Drei, Rapier, Vitest; pipeline Python com OSMnx, GeoPandas/Shapely e projeção métrica SIRGAS 2000 / UTM 22S (EPSG:31982). Eixo X para leste, -Z para norte. Preservar origem geográfica existente ou migrar explicitamente com testes.
Separar runtime, física, entrada, câmera, mundo, interface e dados. Não atualizar estado React por frame para posições e velocidades. Usar passos fixos de simulação quando apropriado, interpolação visual, recursos compartilhados e descarte explícito. Preservar independência entre colisão e visibilidade. Usar coordenadas globais métricas para persistência/rede e floating origin local quando necessário. Não introduzir abstrações sem uso demonstrável.
Estrutura existente a confirmar: src/core, src/world, src/interface, src/shared, tools/geo-pipeline, public/maps/sectors, docs/GEODATA.md. Manter contratos versionados e compatibilidade com a demonstração costeira durante migrações.

## 6. Roadmap executivo

| Marco | Fases | Resultado |
|---|---|---|
| Resultado Technical Alpha | 03.4.3–03.13 | World Engine escalável, território regional validado e builds experimentais PC/MOBILE |
| Exploration Alpha | 04–06 | Controles, veículos terrestres e marítimos, exploração |
| Connected Alpha | 07–08 | LAN e online experimental hospedado pelo jogador, celular, GPS, fotografia e rede social |
| Living World Alpha | 09 | NPCs, trânsito, eventos, clima e atividades |
| Sandbox Alpha | 10 | Economia, profissões e progressão |
| Roleplay Alpha | 10.1–10.6 | Emergências, polícia, combate e consequências |
| Story Beta | 11 | Campanha narrativa |
| Online Beta | 12 | Multiplayer RP persistente e administrável |
A numeração preserva as fases anteriores. As subdivisões abaixo são propostas de organização; dependências técnicas podem justificar reordenação. Clima, dia/noite, armas e níveis de procurado têm prioridade baixa neste momento.

## 7. Technical Alpha — prioridade máxima

### 03.4.3 — Concluir diagnóstico de desempenho
Isolar CPU/JS, React/R3F, GPU, Rapier, sombras, terreno, vias, edifícios, vegetação, água e custos de montagem. Criar toggles temporários de diagnóstico sem alterar a qualidade padrão. Medir F3 fechado e aberto, idle, movimento e rotação, em ambos os mapas, com condições equivalentes. Usar aquecimento de 20–30 s, coleta de 30–60 s e três repetições quando viável. Registrar FPS, frametime médio/P95, draw calls por frame, triângulos, objetos, colliders, tempos de carregamento e memória disponível. GPU timer apenas se suportado; distinguir contagem de recursos de memória em bytes. Não concluir que edifícios são o único gargalo sem evidência.
Aceite: baseline reproduzível, tabela A/B, gargalos identificados ou incertezas explicitadas, recomendação baseada em dados, testes e build.

### 03.5 — HLOD e relevância visual
Reduzir a quantidade de estruturas 3D, não apenas seus polígonos. Selecionar por distância à câmera, tamanho projetado, altura, área, importância visual e relevância para o jogo. Preservar estruturas altas, pontes, torres e landmarks por mais tempo; não inferir altura real a partir de valores estimados. Usar limites de orçamento de objetos/triângulos, agrupamento por célula/material e transições com histerese. Avaliar voo alto e visão oblíqua; física permanece centrada no jogador.

| Faixa indicativa | Representação |
|---|---|
| 0–250 m | Estruturas completas, detalhes, vegetação e vias |
| 250–800 m | Volumes simplificados, sem detalhes menores |
| 800 m–2 km | Estruturas relevantes e agregados urbanos |
| 2–5 km | Landmarks e grandes estruturas |
| 5–15 km | Terreno texturizado e silhuetas essenciais |
| 15–60 km | Relevo regional e horizonte, quando houver dados |
Distâncias são parâmetros iniciais para testes, não garantia de alcance. Evitar seleção aleatória que pisque entre frames. Manter representação coerente durante rotação, voo e deslocamento.
Aceite: redução mensurável de estruturas candidatas e efetivamente desenhadas, preservação da silhueta urbana e comparação controlada com baseline.

### 03.6 — Texturização geográfica
Rasterizar footprints, vias, áreas urbanas, vegetação, praias, água e classes de solo em texturas georreferenciadas estilizadas. Gerar tiles e mipmaps/múltiplas resoluções offline; alinhar UVs e bordas ao sistema métrico. Utilizar cores e variações determinísticas de telhados para simular vista aérea. Evitar duplicação visual de edifícios próximos sobre textura e costuras entre tiles. Avaliar texturas comprimidas e orçamento de VRAM. Não depender de imagens proprietárias.
Aceite: cidade reconhecível de cima sem milhares de edifícios 3D, transições coerentes, alinhamento e licenças documentados.

### 03.7 — Streaming territorial
Evoluir células fixas para hierarquia espacial/quadtree ou solução equivalente validada. Manifestos versionados com bounds, origem, vizinhos, níveis de detalhe, tamanhos e dependências. Separar tiles de terreno, vias, edificações, vegetação, água, landmarks e colisões. Carregar sob demanda, pré-carregar na direção/velocidade de deslocamento, cancelar pedidos obsoletos, limitar concorrência e memória, usar cache LRU e Web Workers para processamento quando útil. Pré-gerar geometrias pesadas no pipeline quando comprovadamente vantajoso. Descarregar recursos GPU/CPU e manter fallback visual. Implementar floating origin com testes de física e coordenadas globais.
Aceite: memória estabiliza em trajetos longos, sem buracos físicos, sem duplicação nas bordas, sem telas de carregamento entre setores, recuperação de falhas de rede e testes de alta velocidade.

### 03.8 — Oceano, hidrografia e infraestrutura
Construir máscara terra/água a partir de costa e polígonos válidos; representar baías, manguezais, rios, praias e ilhas. Oceano procedural em tiles ou malha centrada na câmera, com ondas, cor costeira, espuma e reflexos ajustáveis. Separar visual de superfície física, preparar submersão e flutuabilidade. Batimetria opcional com fonte autorizada. Pontes e viadutos devem possuir tabuleiro elevado, pilares e colisão própria; túneis exigem tratamento do terreno e visibilidade. Interpretar tags bridge, tunnel, layer, lanes, maxspeed quando disponíveis. Não projetar todas as vias diretamente no DEM.
Aceite: costa contínua, travessias transitáveis, água não cobre terra indevidamente, vias em níveis distintos sem colisões incorretas.

### 03.9 — Expansão regional incremental
Validar Matinhos primeiro; expandir em corredores contíguos para Guaratuba, Pontal, Paranaguá, Serra do Mar, ilhas e oceano. Confirmar as ilhas circuladas nas referências. Manter escala 1:1, origem global, costuras DEM e conectividade de estradas. Criar manifestos por região e auditoria de fontes, cobertura e lacunas. Não extrair todo o território detalhado de uma só vez antes de validar streaming.
Aceite: viagens contínuas entre cidades e representação aérea da região planejada, sem regressão crítica de desempenho.

### 03.10 — Otimização regional
Presets independentes para distância, densidade, terreno, sombras, vegetação, água, resolução interna e limite de FPS. LOD adaptativo opcional com histerese e limites. Testar solo, rodovias, voo, mar e travessias. Metas propostas: desktop 60 FPS em 1080p/médio e mobile 30 FPS em qualidade adaptada, condicionadas à definição de hardware de referência. Medir também P95 de frametime, memória e stutter; não prometer FPS universal.

### 03.11 — World Overrides e landmarks personalizados
Definir o contrato já durante a evolução do World Engine, mesmo que a interface venha depois. Manter overrides separados dos dados gerados, versionados e reaplicáveis após regeneração. Permitir substituir, adicionar, corrigir ou ocultar feições; associar ID estável de fonte e fallback geográfico controlado, coordenadas, orientação, dimensões, materiais, modelo GLB/procedural, colisão, LOD, relevância, referência e licença. Detectar IDs desaparecidos e conflitos; não substituir silenciosamente a estrutura errada. Aplicar alterações também às texturas distantes, mapa e colisões quando pertinentes.
Fluxo de referência fotográfica: usuário fornece foto(s), localização/ID e dimensões se conhecidas; Codex identifica a feição, propõe modelo low-poly, cria asset procedural ou script Blender/GLB quando disponível, integra e valida visualmente. Uma foto não determina lados ocultos ou medidas exatas: registrar estimativas. Não editar diretamente JSON gerado. Priorizar locais reconhecíveis, pontes, praças, prédios da orla e estruturas portuárias.

### 03.12 — World Editor no F3
Selecionar feição por raycast ou mapa, exibir ID, fonte, coordenadas e propriedades; editar altura, posição, rotação, escala, materiais, telhado, relevância e modelo. Preview, desfazer/refazer, validação, exportação/importação de override. Botão Copiar contexto para o Codex com ID, coordenadas, bounds, setor, propriedades e referência de asset. No navegador, exportar arquivo ou usar mecanismo de desenvolvimento autorizado; não presumir acesso irrestrito ao filesystem. Ferramenta exclusiva de desenvolvimento/admin autorizado, indisponível para jogadores comuns online.

### 03.12.1 — Texturização definitiva e identidade visual (Implementação disponível; aceite pendente)
Após concluir a expansão regional e hidrografia, implementar materiais estilizados de areia seca/molhada, terra, grama, rochas, asfalto, calçadas, fachadas e telhados; integrar máscaras geográficas, vegetação costeira e transições com água. Utilizar texturas repetíveis, atlas, mipmaps, materiais compartilhados e resoluções por preset. Validar no preset Baixo e preservar HLOD, streaming e escala 1:1. Não confundir esta etapa com a rasterização distante da 03.6.
Aceite: superfícies reconhecíveis, continuidade entre tiles, comparação visual e orçamento de memória documentado, sem regressão crítica.


### 03.13 — Integração multiplataforma: controles, modo paisagem e builds PC e MOBILE (Planejado)
Executar após a estabilização do World Engine e a texturização definitiva (03.12.1), antes da implementação de veículos e sistemas complexos. Preservar React, TypeScript, Vite, Three.js, React Three Fiber e Rapier; manter uma única base de código para web, PC e mobile. Não migrar de motor nem duplicar mecânicas. A integração não constitui autorização para iniciar esta fase agora.

### 03.13.0 — Controles unificados e mobile horizontal
Criar Input Manager com ações independentes de dispositivo, compartilhadas por teclado/mouse, toque e gamepads USB/Bluetooth via Gamepad API. Suportar padrões Xbox, PlayStation e genéricos quando reconhecidos, conexão/desconexão, deadzone, sensibilidade, remapeamento, navegação de menus, prompts dinâmicos e vibração quando disponível. No mobile, permitir jogar em paisagem, com HUD responsivo, áreas seguras, joystick esquerdo, câmera por gesto à direita, botões contextuais, multitouch e ajustes de tamanho/posição/opacidade. Tela cheia e bloqueio de orientação quando suportados; fallback com instrução para girar o aparelho, sem impedir uso por falta da API. Testar mudança de orientação, pausa/retomada e perda de foco, evitando comandos presos. Compatibilidade com controle Bluetooth no celular e ocultação opcional dos controles virtuais. Preservar teclado/mouse e preparar ações para veículos futuros.


### 03.13.1 — Fundação de plataforma e assets
Introduzir src/platform com contratos pequenos para identificação de plataforma, armazenamento, ciclo de vida, caminhos de assets, tela cheia e capacidades do dispositivo. Preservar a chave caicara-settings e prever migração versionada de preferências e futuros salvamentos. Validar carregamento local de mapas, texturas, GLB e WASM Rapier, inclusive chunks dinâmicos e streaming territorial. Permitir sessão offline sem servidor Vite ou rede externa quando os assets necessários estiverem instalados; documentar downloads opcionais de regiões e seus limites. Manter build web funcional. Avaliar PWA instalável com manifesto, service worker, cache versionado e downloads territoriais opcionais; evitar cache ilimitado e permitir limpeza/atualização. PWA é complementar aos instaladores PC e Android, não substituta.


### 03.13.2 — Build PC (Windows prioritário)
Avaliar Electron como opção inicial, com Chromium integrado e empacotamento via ferramenta compatível, como electron-builder. Gerar executável e instalador .exe para Windows x64, sem exigir Node.js ou navegador instalado pelo jogador. Prever Linux (.AppImage ou pacote equivalente) e macOS (.app/.dmg) conforme ambiente de build, assinatura e testes disponíveis. Configurar ícone, versão, nome Vida Caiçara, janela, tela cheia, resolução, captura de mouse, teclado e gamepad quando disponível. Usar contextIsolation, sandbox e nodeIntegration desativado no renderer; limitar IPC a operações necessárias e validar entradas. Não expor filesystem irrestrito nem ferramentas administrativas. Avaliar Tauri somente mediante benchmark comparável de compatibilidade, memória e desempenho.


### 03.13.3 — Build MOBILE (Android prioritário)
Integrar Capacitor ao build Vite e gerar APK de teste instalável; preparar AAB assinado para futura distribuição, sem publicar automaticamente. Configurar Android Studio/SDK, Gradle, identificador de aplicativo, orientação paisagem, áreas seguras, multitouch, joystick, câmera por gestos, botão voltar e pausa/retomada. Verificar suporte a WebGL2 e WASM, perda/restauração de contexto gráfico e recuperação após suspensão. Definir presets mobile com resolução interna, densidade, sombras, vegetação, água, distância de visão, orçamento de memória e limite de FPS ajustáveis. iOS permanece expansão opcional, condicionada a macOS/Xcode e validação real. Não solicitar permissões nativas desnecessárias.


### 03.13.4 — Pipeline de builds, testes e desempenho
Propor scripts npm run build:web, npm run dev:desktop, npm run build:windows, npm run build:linux e npm run build:android; adicionar comandos macOS/AAB quando suportados. Documentar pré-requisitos, plataformas de compilação, assinatura, versionamento, tamanho dos pacotes e procedimento de instalação. Manter certificados e segredos fora do Git. Comparar web, PC e Android com cenas equivalentes, registrando hardware, resolução interna, preset, FPS, frametime P95, RAM, carregamento e estabilidade; no mobile, observar aquecimento e consumo de bateria quando mensuráveis. Não pressupor ganho de FPS por empacotamento. Metas iniciais condicionadas ao hardware: 60 FPS no PC e 30 FPS no mobile, sem garantia universal. Validar ambos os mapas, deslocamento, voo, câmera, minimapa, HLOD, streaming, colisões e funcionamento offline; testar em dispositivos físicos e registrar pendências quando indisponíveis.


### 03.13.5 — Preparação para distribuição futura
Preservar compatibilidade de saves por versão e plataforma, separar builds de desenvolvimento e distribuição, remover ferramentas de benchmark exclusivas do desenvolvimento e restringir F3 administrativo em sessões online. Preparar empacotamento reproduzível e integração contínua quando útil. Steam, Google Play e demais lojas são possibilidades futuras, sujeitas a requisitos, contas, assinatura e autorização específica. Na fase 07, validar interoperabilidade dos clientes web, PC e mobile com o mesmo protocolo; priorizar hospedagem de sessões no PC, sem exigir que Android hospede servidores.

Aceite: build web sem regressões, instalador Windows e APK Android gerados e testados em hardware real quando disponível; inicialização sem Vite, carregamento de assets locais, controles funcionais, preferências persistentes, pausa/retomada e relatório comparativo de desempenho. Se não houver SDK, assinatura ou dispositivo adequado, distinguir artefatos gerados de validação pendente. Não considerar a fase concluída apenas por compilar.

## 8. Exploration Alpha

### 04 — Controles e acessibilidade
Consolidar e validar a fundação de controles antecipada na 03.13.0, sem duplicar a implementação. Gamepad API, abstração de ações compartilhada com teclado/mouse e toque, detecção de conexão, deadzones, sensibilidade, remapeamento, prompts dinâmicos, navegação de menus e vibração quando suportada. Analógico esquerdo movimento/direção, direito câmera, gatilhos aceleração/freio, ações contextuais, atalhos de mapa/celular. Testar padrões Xbox/PlayStation e mobile quando disponível. Preservar controles existentes.

### 05 — Veículos terrestres
Arquitetura comum de entidades veiculares com configurações específicas: carro popular, carro esportivo/superesportivo, motocicleta convencional e esportiva, bicicleta, caminhonete 4×4 e caminhão de carga. Física com suspensão, direção, frenagem, aderência, entrada/saída segura, câmeras, passageiros, faróis, buzina, velocímetro; combustível, danos e manutenção podem evoluir depois. Spawn inicial pelo F3, sem dependência de economia. Modelos fictícios low-poly. Velocidades indicativas: popular 160 km/h, superesportivo até 320 km/h; ajustar dirigibilidade e balanceamento. A 320 km/h são cerca de 89 m/s: usar como teste de streaming e pré-carga de colisões. Personalização futura de pintura, rodas e componentes.

### 06 — Embarcações
Lancha, barco de pesca e jet ski; flutuabilidade simplificada, propulsão, direção, entrada/saída, passageiros e navegação. Travessias entre continente e ilhas, limites marítimos claros e recuperação de veículo/personagem. Preparar transporte e pesca futuros.
Marco Exploration Alpha: mundo regional explorável com controles, veículos e navegação, sem exigir NPCs, economia ou combate.

## 9. Connected Alpha

### 07 — Multiplayer LAN e online experimental hospedado pelo jogador
Arquitetura cliente-servidor (listen server ou processo servidor separado no computador anfitrião), não P2P puro. A mesma implementação deve atender LAN e conexões remotas, sem exigir VPS ou conta em serviço externo para jogar localmente. Meta inicial proposta: 2–8 jogadores. O anfitrião pode jogar enquanto hospeda; cada cliente renderiza seu próprio território.

### 07.1 — Fundação multiplayer e hospedagem LAN
Avaliar Node.js/TypeScript com WebSockets ou Colyseus, sem compromisso prematuro. Servidor autoritativo para estado compartilhado, IDs, validação de comandos, posições e veículos; interpolação, reconciliação quando necessária, gerenciamento de interesse espacial, snapshots, entrada/saída, reconexão, chat, nomes, aparência, animações, passageiros e horário compartilhado. Pausa e celular não congelam a sessão compartilhada.
Menu: Hospedar partida, Buscar partidas LAN e Conexão direta (IP, porta ou URL). Descoberta automática LAN é opcional e pode exigir suporte do servidor local; conexão manual deve sempre estar disponível. Documentar inicialização, firewall e encerramento. Expor Vite sozinho não é multiplayer.

### 07.2 — Acesso pela internet sem servidor dedicado
Preferir um único endpoint HTTP(S) para frontend compilado, assets, mapas, API e WebSocket (porta 3000 apenas como exemplo configurável). Cliente deriva o endpoint WebSocket da origem da página, usando wss:// quando acessado por HTTPS; não fixar localhost ou IP privado no cliente remoto. Suportar execução local pelo terminal do VS Code e encaminhamento explícito da porta por VS Code Port Forwarding/Dev Tunnels, quando disponível e compatível com WebSocket. O anfitrião compartilha a URL com amigos em outras redes. Alternativas opcionais: Tailscale, Cloudflare Tunnel ou encaminhamento no roteador (sujeito a CGNAT, firewall e configuração TLS). Não criar túneis nem abrir portas públicas automaticamente. O computador anfitrião deve permanecer ligado e o servidor ativo.

### 07.3 — Segurança e desempenho da sessão hospedada
LAN como padrão; exposição externa somente por escolha explícita. Para acesso remoto, exigir autenticação de sessão ou convite/senha de sala, limitar participantes, validar mensagens e permissões no servidor, aplicar limites de taxa e tamanho de payload, validar origens permitidas e utilizar HTTPS/WSS. Não expor servidor de desenvolvimento, HMR, segredos, arquivos privados, F3 administrativo ou editor de mundo. Ferramentas de depuração autorizadas pelo servidor, não pelo cliente. Separar salvamentos offline, sessões hospedadas e servidores RP públicos. Não confiar no cliente para economia, dano, inventário ou permissões.
Medir latência, jitter, reconexão, banda de upload, custo de simulação no host e carregamento inicial de mapas/assets. Usar cache e streaming territorial para evitar transferir o mapa inteiro a cada conexão. Registrar limites e disponibilidade do provedor de túnel; não prometer compatibilidade ou desempenho sem testes. Não depender de túnel específico no protocolo de jogo.
Aceite: dois computadores físicos na mesma rede conseguem jogar juntos, ver movimentos e veículos sincronizados, reconectar e explorar regiões distintas. Validar também dois clientes em redes diferentes usando uma URL pública autorizada, carregamento de assets e conexão WSS, rejeição de acesso não autorizado, encerramento do host e recuperação de desconexão. Se testes físicos ou externos não forem possíveis, registrar pendência explicitamente. Não considerar esta fase equivalente ao RP online dedicado da fase 12.

### 08.1 — Celular do personagem
Interface integrada ao universo do jogo, responsiva e navegável por controle/toque. Atalho P sugerido; direcional para cima no controle. Aplicativos modulares com dados reais do runtime quando disponíveis: Trabalhos (empregos e bicos), Mapas, Banco, Perfil (saúde, energia, habilidades, reputação), Mensagens, Contatos, Veículos, Classificados, Câmera/Galeria, Clima, Agenda, Ajustes, Descobertas, Rádio e Rede Social. Apps dependentes de sistemas futuros devem ser identificados como indisponíveis, sem simular integração concluída.

### 08.2 — Mapa e GPS
Migrar mapa ampliado atual para o aplicativo Mapas do celular, reutilizando dados e componentes. Tecla M e toque no minimapa abrem diretamente o app, sem passar pela tela inicial do celular. Orientação horizontal ou modo expandido para preservar legibilidade; manter minimapa no HUD. Zoom, pan, camadas, posição, busca, marcadores, rotas rodoviárias e marítimas quando disponíveis, amigos com permissões e destinos de trabalhos. Não duplicar motor 3D para mapa.

### 08.3 — Fotografia e descobertas
Câmera do celular captura imagens do jogo; galeria, modo fotografia com câmera livre, filtros e ocultação de HUD, álbum de viagens, locais visitados e progresso por região. Armazenar imagens com limites de tamanho e quantidade; não capturar desktop ou dados externos. Permitir exportação local quando apropriado.

### 08.4 — Rede social interna
Rede fictícia (nome provisório Maré), inspirada no conceito de redes sociais em jogos de mundo aberto. Perfis, fotos, legendas, feed, curtidas, comentários, seguidores, localização opcional, notificações; vídeos curtos posteriormente. LAN usa armazenamento do anfitrião. NPCs poderão publicar notícias, eventos, anúncios e acontecimentos narrativos após implementação do mundo vivo. Online exige autorização, limites de upload, moderação, denúncia, bloqueio e privacidade; não expor coordenadas de jogadores sem consentimento.

## 10. Living World Alpha

### 09.1 — NPCs e trânsito
Pedestres e veículos com rotinas, navegação, comportamento contextual, horários, ocupações e interação. Simular em níveis de detalhe de IA: entidades próximas completas, distantes agregadas ou dormentes. Orçamento de população, spawn/despawn determinístico quando útil e integração com streaming. Trânsito com faixas, cruzamentos e regras simplificadas. Não simular cada NPC de toda a região continuamente.

### 09.2 — Dia/noite e clima (baixa prioridade atual)
Relógio de mundo, passagem de tempo configurável, sol, lua, estrelas, amanhecer/entardecer, iluminação noturna e luzes urbanas. Clima: céu limpo, nuvens, chuva, tempestade, neblina, vento, temperatura; marés e aderência de superfícies como extensões. Sincronizar estado temporal e meteorológico em multiplayer. F3 permite testes de horário/clima. App Clima mostra previsão simulada. Efeitos devem respeitar orçamento de desempenho; não bloquear expansão territorial.

### 09.3 — Rádio e notícias
Rádio veicular e celular, estações fictícias de gêneros variados, notícias regionais baseadas em eventos do jogo, volume independente e reprodução contínua quando apropriado. Música original, licenciada ou autorizada. Separar rádio policial de entretenimento. Preparar áudio espacial e acessibilidade (legendas/transcrições).

### 09.4 — Aeronaves e lazer
Helicóptero civil, avião monomotor e hidroavião; aeronaves de emergência posteriormente. Física de voo adequada ao estilo do jogo, decolagem/pouso, câmera, instrumentos e streaming em altitude/velocidade. Corridas, encontros automotivos, passeios, trilhas, pesca recreativa e eventos multiplayer. Atividades devem respeitar regras de sessão e não depender obrigatoriamente de combate.

## 11. Sandbox Alpha — economia e profissões

### 10 — Sistemas de vida e progressão
Economia com moeda fictícia, carteira/banco, transações, inventário, lojas, compra/venda, aluguel, propriedades, empresas, veículos pessoais, habilidades, reputação, saúde e energia. Empregos formais e bicos acessíveis pelo celular, com requisitos, localização, remuneração, objetivos e conclusão verificável. Exemplos: entregas, transporte, logística portuária, pesca, jardinagem, comércio, turismo e serviços. Persistência versionada, transações idempotentes, validação de saldo e separação por modo. Balancear economia e evitar recompensas duplicadas. Atividades ilegais fictícias são opcionais e devem ter consequências de gameplay.

### 10.1 — Central de ocorrências e eventos dinâmicos
Motor de eventos originados por jogadores, NPCs ou geração aleatória contextual. Ocorrências possuem ID, tipo, localização, gravidade, serviços necessários, estado, participantes, tempo e resolução. Estados sugeridos: criada, despachada, aceita, em atendimento, resolvida/cancelada. Distribuir chamados via celular e rádio, permitir atendimento conjunto, evitar eventos duplicados e recompensas indevidas. NPCs podem responder quando não houver jogadores disponíveis. Exemplos: acidentes rodoviários/marítimos, incêndios, afogamentos, emergências médicas, desaparecimentos, deslizamentos e ocorrências policiais fictícias.

### 10.2 — Profissão policial
Patrulhamento, recebimento de chamados, atendimento a ocorrências, fiscalização fictícia, veículos e equipamentos próprios, progressão e remuneração. Integrar com central, reputação, multas e sistema de procurado. Permitir atuação cooperativa com bombeiros e paramédicos. Não reproduzir protocolos operacionais reais sensíveis; mecânicas abstratas de jogo.

### 10.3 — Profissão de bombeiro
Incêndios urbanos/florestais simulados, resgate em acidentes, afogamentos, busca e salvamento, apoio em desastres. Caminhão, embarcação e equipamentos fictícios. Objetivos, avaliação de atendimento e integração com paramédicos/polícia.

### 10.4 — Profissão de paramédico
Ambulância, chamados médicos, avaliação e estabilização abstratas, transporte ao hospital e recuperação do personagem. Mecânicas de saúde fictícias, sem pretensão de treinamento médico real. Cooperação em acidentes e emergências.

### 10.5 — Rádio policial e níveis de procurado (baixa prioridade atual)
Rádio fictícia sempre ativa em segundo plano no celular, inclusive fechado, com controle de volume, opção de silenciar, histórico e legendas. Transmissões geradas exclusivamente por eventos internos; nenhuma conexão a frequências reais. Informar ao jogador quando houver busca por seu personagem, além de ocorrências gerais. Níveis indicativos 0–5, de nenhuma ocorrência até resposta prioritária. Considerar gravidade, identificação fictícia, testemunhas NPC, histórico, multas, prisão e consequências financeiras. Estado individual validado pelo servidor. HUD opcional. Implementar após central de eventos e IA policial.

### 10.6 — Armas e combate (baixa prioridade atual)
Combate corporal, categorias fictícias de armas brancas e de fogo, inventário, munição, recarga, animações, mira, dano, saúde, recuperação e consequências legais simuladas. Priorizar regras de jogo e balanceamento, não instruções de uso real. Servidor valida ações, alcance e dano; não confiar no cliente. Permitir sessões sem armas/combate, regras de PvP, proteção contra abuso e moderação. Integrar com polícia e paramédicos. Não tornar combate necessário para progressão legítima.

## 12. Story Beta — Fase 11
Campanha narrativa independente do Sandbox, com protagonista e elenco fictícios, capítulos, objetivos principais e secundários, diálogos, cutscenes, checkpoints e progressão. Usar o território real como cenário, não atribuir crimes fictícios a pessoas ou empresas reais. Desbloqueio gradual de regiões conforme narrativa; mapa e sistemas compartilhados com Sandbox, salvamentos separados. Permitir exploração livre quando coerente com o capítulo.
11.1: bíblia narrativa, personagens, temas e estrutura de capítulos (premissa inicial discutida: chegada de ônibus a Matinhos, acolhimento pelo primo Ramone e primeiros bicos; roteiro definitivo sujeito a aprovação). 11.2: motor de missões orientado a estados, condições, objetivos, recompensas e recuperação de falhas. 11.3: diálogos, cenas e integração com celular, veículos e eventos. 11.4: campanha inicial vertical slice em Matinhos; expandir capítulos somente após validação. 11.5: testes de progressão, salvamento, retomada, acessibilidade e finais conforme roteiro aprovado.
Aceite: capítulo jogável do início ao fim, sem softlocks, progresso recuperável e independência do Sandbox. Não inventar enredo definitivo sem aprovação.

## 13. Online Beta — Fase 12
Evoluir a base LAN e online experimental hospedada pelo jogador (fase 07) para multiplayer RP online com servidores dedicados autoritativos. Avaliar stack definitiva após benchmarks (Node/Colyseus ou ASP.NET Core, PostgreSQL/PostGIS, Redis quando necessário). Não assumir que LAN ou acesso remoto por túnel já resolve segurança, disponibilidade ou escalabilidade pública.
12.1: protocolo versionado, autenticação, contas, sessões, personagens e reconexão segura. 12.2: persistência por servidor, economia transacional, inventário, propriedades, veículos, backups e migrações. 12.3: gerenciamento de interesse espacial, snapshots/deltas, previsão/interpolação, limites de taxa e validação de ações; testes de carga antes de definir capacidade. 12.4: profissões, ocorrências e eventos cooperativos, chat e voz opcional com permissões e moderação. 12.5: administração de servidores, papéis, logs de auditoria, denúncias, bloqueios, sanções, regras RP e ferramentas antiabuso. 12.6: implantação, TLS, observabilidade, recuperação de falhas, privacidade, retenção de dados, proteção contra trapaças e testes de segurança. 12.7: beta fechado e expansão gradual.
Separar servidor de produção de ferramentas F3, spawn e editor. Nunca confiar em dinheiro, inventário, dano, permissões ou teleporte informados pelo cliente. Segredos somente no servidor. Não definir monetização, capacidade pública ou hospedagem final sem aprovação e medições.

## 14. Critérios transversais de qualidade
- Executar testes frontend, pipeline Python e build conforme escopo; adicionar testes de regressão para alterações críticas.
- Validar visualmente no navegador, incluindo câmeras, minimapa, controle e mobile quando aplicável. Não declarar teste físico que não ocorreu.
- Benchmark com mapa, build, resolução, preset, posição, orientação, duração e hardware registrados. Comparar antes/depois sob condições iguais; documentar limitações.
- Preservar escala métrica, atribuição geográfica, licenças de assets, estabilidade de IDs, salvamentos e compatibilidade de contratos.
- Evitar vazamentos de recursos, processamento pesado por frame, stutter de streaming, colisões ausentes e regressões de entrada.
- Interface responsiva, navegação por teclado/controle, textos legíveis e opções de áudio/efeitos.
- Segurança e privacidade por padrão em rede; ferramentas de desenvolvimento não disponíveis a usuários comuns.
- A partir da fase 03.13, preservar builds web, PC e MOBILE e executar testes de regressão pertinentes a cada plataforma; não declarar compatibilidade física sem evidência.
- Nenhuma fase é concluída apenas porque o código compila: distinguir implementação, testes automatizados, validação manual e resultados medidos.

## 15. Protocolo de execução e relatório por fase
1. Inspecionar arquitetura, alterações pendentes, documentação e testes existentes.
2. Definir escopo, dependências, riscos e critérios de aceite; não iniciar fases futuras sem autorização.
3. Implementar incrementalmente, preservando comportamento anterior e evitando refatorações amplas desnecessárias.
4. Testar, medir, validar visualmente e corrigir regressões.
5. Atualizar README, ARCHITECTURE, GEODATA e ROADMAP conforme mudanças efetivas.
6. Entregar relatório: diagnóstico, arquivos alterados, decisões, funcionalidades operacionais, testes e comandos, benchmarks, limitações, pendências e próxima fase recomendada.

## 22. Próxima ação autorizada de planejamento
Ao anexar este documento ao Codex, consolidar o roadmap e reconciliar o estado real com os relatórios. A prioridade autorizada é continuar a Fase 04 dos relatórios de execução: eliminar reconstruções globais de HLOD, preparar geometria incrementalmente, dividir DEM em blocos e aplicar orçamentos globais; definir corredor territorial e importar Guaratuba, Pontal do Paraná, Paranaguá e Ilha do Mel; concluir máscaras costeiras, oceano e hidrografia; integrar mapa e teleporte global; validar estabilidade. Não iniciar texturização definitiva, controles novos, builds instaláveis ou gameplay sem autorização posterior.
Visão de longo prazo: um litoral paranaense reconhecível e contínuo em escala real, explorável por terra, mar e ar, com boa taxa de quadros, liberdade de simulação de vida, interação social, profissões, narrativa e multiplayer. O tamanho do território não deve determinar linearmente o custo de renderização ou simulação por jogador.

### Reconciliação do repositório — fase 03.5, 13/12/2026
A identidade oficial passa a Vida Caiçara (anteriormente Caiçara Life). O texto mestre acima mantém todas as fases e funcionalidades futuras. Registro histórico da execução 03.5; sua restrição temporal foi substituída pela autorização territorial da seção 22. Não é a autorização vigente.

O baseline verificado tinha 75 testes frontend aprovados, não 47. O relatório de profiling 03.4.3 está em ARCHITECTURE, incluindo três repetições e incertezas de hardware/viewport; seus números não são diretamente comparáveis a novas sessões. A correção StrictMode/Rapier está presente e continua protegida por teste. A fase 03.5 implementa seleção 3D, relevância, hierarquia 800/100 m, proxies provisórios, instancing, cache limitado, física independente e diagnóstico. Seu aceite depende das medições e pendências explicitadas em [PHASE_03_5_REPORT.md](PHASE_03_5_REPORT.md), sem transformar compilação em validação visual universal.

### Planejamento multiplataforma — versão 1.3
A fase 03.13 permanece planejada, não implementada. A ordem acordada é expansão/hidrografia → texturização definitiva → controles unificados, mobile paisagem e builds PC/MOBILE → veículos e demais sistemas. Windows e Android são os alvos instaláveis prioritários; Linux, macOS e iOS dependem de ambiente e validação. Nenhum novo build instalável foi produzido nesta atualização documental.


### Reconciliação de numeração — checkpoint territorial
Os relatórios PHASE_04_1_REPORT.md a PHASE_04_5_REPORT.md e PHASE_04_REPORT.md usam Fase 04 para o pacote territorial. No roadmap mestre, esse pacote corresponde principalmente às fases 03.7–03.10, com extensão do mapa e teleporte da 03.6. Preservar os identificadores históricos dos relatórios e a numeração das fases de gameplay (04–12). A fase 04 de controles do roadmap mestre é distinta da Fase 04 dos relatórios territoriais. A ordem de execução prevalece sobre a numeração: concluir pacote territorial, texturização definitiva (03.12.1), integração multiplataforma (03.13), veículos. World Overrides e World Editor permanecem planejados e podem ser encaixados conforme dependências, sem bloquear controles ou builds desnecessariamente.

### Reconciliação efetiva — 14/12/2026

Roadmap 1.3 incorporado. A Fase 04 territorial dos relatórios corresponde principalmente a 03.7–03.10 e não à fase 04 de controles. A prioridade vigente é a consolidação do checkpoint territorial; 03.12.1, 03.13 e gameplay continuam planejados. Fonte anterior preservada em [archives/ROADMAP_PRE_1_3.md](archives/ROADMAP_PRE_1_3.md).

Inspeção confirma ausência de metadados Git nesta cópia, streaming por categoria, raster e teleporte existentes, DEM ainda integral e nenhuma nova região ou oceano publicado. A retomada implementa identidade estável por categoria, atualização HLOD por pai de 800 m e conservação do cache entre publicações; ainda existem varredura do conjunto residente e particionamento espacial global. Aceite territorial permanece parcial; testes e limites em [PHASE_04_REPORT.md](PHASE_04_REPORT.md).

Checkpoint 04.4: atlas 2D independente do streaming 3D implementado em três escalas; ampliação territorial, validação visual e aceite integral permanecem pendentes.

## Integração do personagem Human 3D — 17/12/2026

Modelo GLB com esqueleto integrado como visual do jogador, clipes procedurais adaptados, fallback anterior e diagnóstico no F3. Validação inicial em desenvolvimento e produção no cenário demonstrativo; aprovação visual completa, otimização mobile/LOD e inspeção em todos os mapas seguem pendentes. Ver [relatório técnico](CHARACTER_3D_INTEGRATION_REPORT.md).

## Autorização e entrega 03.12.1 — 14/12/2026

Autorização posterior permite avançar à texturização apesar do aceite integral pendente da Fase 04; prevalece sobre as restrições históricas de início acima. Implementadas máscaras terrestres no DEM/panorama, acabamentos compartilhados, retirada das malhas verdes e investigação de Guaratuba. Validação visual completa e benchmark sustentado continuam pendentes. Não renumerar relatórios anteriores nem iniciar 03.13 automaticamente. Ver [relatório 03.12.1](PHASE_03_12_1_REPORT.md).

## Protótipo antecipado 03.12.3 — 15/12/2026

Autorizado antes do refinamento final da texturização: Compacto 01 experimental via F3, com física Rapier, entrada/saída, câmera, HUD e integração conservadora com World Streaming. Ver [relatório 03.12.3](PHASE_03_12_3_REPORT.md). A fase definitiva de veículos, gamepads, economia, danos e tráfego permanece planejada. Todas as pendências artísticas e territoriais da 03.12.2 seguem abertas.

### Estabilização 03.12.3 — 15/12/2026

O protótipo recebeu busca lateral de spawn, mensagens de rejeição e limite explícito de consultas do gate por passo físico. Aceite de desempenho permanece pendente de comparação A–F controlada e validação visual após a correção. A etapa definitiva de veículos continua planejada.

### 03.12.3 — refinamento de condução e conectividade, checkpoint parcial

Física A: freio automático ao soltar acelerador removido; resistências físicas, freio traseiro e aderência gradual configuráveis no F3. Estabilidade B: causa dos picos ainda requer profiling reproduzível. Pontes C: auditoria encontrou ausência de tags de ponte nas vias publicadas; nenhuma ponte foi publicada. Viagem contínua por ponte e aceite integral permanecem pendentes. Ver [relatório](PHASE_03_12_3_REPORT.md).

### 03.12.3 — oscilação veicular e metadados de ponte

Checkpoint A: resistência corrigida com impulso por passo e limite de momento; teste Rapier de 30 s em repouso passou. Checkpoint B iniciado: tags de ponte recuperáveis dos snapshots OSM e preservadas pelos exportadores, mas derivados e pontes ainda não publicados. Checkpoint C, profiling dos travamentos, pendente. Ver [relatório](PHASE_03_12_3_REPORT.md).

## 03.12.4 — Evolução visual do mundo (autorizada em 16/12/2026)

Esta frente sucede o protótipo 03.12.3 sem renumerar as fases de gameplay. Parte 01, infraestrutura viária e solo urbano, está em andamento: classificação, pavimentações, calçadas visuais, meios-fios e marcação central inicial. A validação visual, o solo urbano e a consolidação de cruzamentos permanecem abertos. Ver [relatório 03.12.4](PHASE_03_12_4_REPORT.md).

| Parte | Escopo | Estado |
|---|---|---|
| 01 | Infraestrutura viária e solo urbano | Em andamento |
| 02 | Arquitetura procedural das edificações: casas, sobrados, prédios, telhados, fachadas, portas, janelas, garagens, sacadas, muros e portões | Planejado |
| 03 | Vegetação e cobertura natural: árvores, palmeiras, arbustos, gramados, restinga, Mata Atlântica e montanhas | Planejado |
| 04 | Mobiliário e infraestrutura urbana: postes, fiação, iluminação, placas, semáforos, pontos de ônibus, lixeiras e bancos | Planejado |
| 05 | Pontes e estruturas especiais: tabuleiros, viadutos, rampas, guarda-corpos, vias sobrepostas e continuidade física | Planejado; depende de dados e validação |
| 06 | Iluminação, atmosfera e acabamento: materiais, sombras, oclusão, névoa e consistência artística | Planejado |
| 07 | Consolidação e otimização: expansão territorial, benchmark, memória, GPU, desktop e mobile | Planejado |

### 03.12.4 — Parte 01.2, segunda rodada da infraestrutura viária (16/12/2026)

Checkpoint parcial: metadados OSM das 7.497 vias publicados após comparação com os derivados anteriores, mantendo geometrias, demais categorias e DEM; materiais procedurais de asfalto, hexágonos, blocos e concreto; calçadas visuais omitidas em conflitos locais com edifícios e água; recuo em nós topológicos; presets de inspeção no F3. A física aprovada não mudou. Passaram 169 testes TypeScript, 42 Python e o build. A comparação visual A/B foi registrada, mas o desempenho ainda requer validação controlada fora desta sessão. Faltam malha de cruzamentos, sinalização completa, solo urbano, tratamento de bordas de célula e ensaios de condução. A Parte 01 permanece **em andamento**; a Parte 02 de edificações não foi iniciada. Ver [relatório da segunda rodada](PHASE_03_12_4_PART_02_REPORT.md).

### 03.12.4 — Parte 01.3, terceira rodada da infraestrutura viária (16/12/2026)

Coberturas visuais de junções entre ways coincidentes, consulta de obstáculos em células vizinhas, continuidade das marcações ao dividir vias e índices espaciais para geração detalhada foram implementados. O F3 agora captura três séries de 30 s por timestamps de frame e exporta JSON bruto. Uma amostra de CPU de 150 vias caiu de aproximadamente 4,6 s para 0,24–0,35 s após o índice de água; isso não equivale ao FPS em gameplay. Passaram 174 testes TypeScript, 42 Python e o build. O piloto A tem comparação visual básica/detalhada; uma sobreposição triangular no modo básico foi coberta, restando uma pequena quina. Nos pilotos B, C e Guaratuba há capturas adicionais; no C, a trilha que atravessava visualmente o asfalto foi corrigida. Houve percurso curto em veículo no A e teleporte A–B–A funcional após ajuste da translação física do personagem. O aceite provisório da Parte 01 foi reaberto em 17/12/2026 após testes manuais relatarem stalls em condução/voo e ruído branco. A Parte 02 permanece bloqueada. O encontro viário no B, spawn costeiro próximo da água, percurso longo, travessia de células e desempenho em hardware alvo permanecem no backlog. A física veicular foi preservada. Ver [relatório da terceira rodada](PHASE_03_12_4_PART_03_REPORT.md).

### 03.12.4 — Parte 01.4, estabilidade do mundo aberto (17/12/2026)

Em andamento, aceite pendente do desenvolvedor. O F3 ganhou histórico de frametime, percentis, FPS low e contadores de stalls; a captura deixa de rejeitar um travamento real acima de 1 s com a aba visível. A prioridade de páginas passou a considerar trajetória, câmera e altitude, e a admissão tem limite de tempo configurável. Estas mudanças requerem benchmark A/B em movimento e reprodução do ruído branco no hardware alvo antes de declarar estabilidade. Ver [relatório 01.4](PHASE_03_12_4_PART_04_REPORT.md).

A rodada 01.4.4 adicionou nove cenários temporizados no F3, exportação de telemetria por segundo e política de preempção seletiva dos workers. Uma captura parada de 30 s foi válida; uma caminhada de 60 s percorreu distância insuficiente e não valida streaming. O ruído branco, a memória em cinco minutos, a comparação A/B controlada e a validação em carro/helicóptero continuam pendentes. O console registrou um erro React durante recarga de desenvolvimento. A fase segue aberta; ver [relatório 01.4.4](PHASE_03_12_4_PART_04_4_REPORT.md).

A rodada 01.4.5 removeu a direção da câmera da residência territorial, reduziu publicações React não físicas, reutilizou contexto viário nos workers e reservou geometria para veículos. O ensaio local de rotação ficou sem stalls >250 ms, mas o voo baixo permaneceu em 25,9 FPS com 101 stalls >250 ms em 120 s, antes do ajuste final de colliders. A condução rodoviária foi válida (1.789 m, 40,1 FPS), ainda com 22 stalls >250 ms; a caminhada foi invalidada por bloqueio após 22 m. As condições não equivalem ao viewport/sessão do desenvolvedor. A exceção React e o ruído branco não tiveram causa comprovada; a validação do desenvolvedor continua bloqueando 01.5–01.7 e Parte 02. Ver [relatório 01.4.5](PHASE_03_12_4_PART_04_5_REPORT.md).

A rodada 01.4.6 separou estrutura e detalhes das edificações, estabilizou chaves de cache por grupo de 100 m, levou cores determinísticas aos LODs intermediários/distantes e adicionou A/B no F3. No voo baixo local, o modo original fez 523 construções estruturais em 120 s (16,10 FPS, 80 stalls >250 ms); o incremental corrigido fez 117 construções estruturais e 111 de detalhes (18,98 FPS, 77 stalls). Um voo incremental de cinco minutos percorreu 8,14 km, com 39,46 FPS em faixa menos densa e 110 stalls >250 ms; o heap não cresceu no intervalo líquido. A melhora de fluidez é parcial: picos longos persistem, o ruído branco não foi reproduzido de forma conclusiva e o hardware/viewport do desenvolvedor não foi revalidado. O piloto offline Python abrange uma página, sem troca do formato em produção. **Aceite pendente; 01.5–01.7 e Parte 02 continuam bloqueadas.** Ver [relatório 01.4.6](PHASE_03_12_4_PART_04_6_REPORT.md).

A rodada 01.4.7 integrou cinco páginas VCBS1 e quatro grupos de malha VCBM1 de 100 m como piloto selecionável no F3, com validação e fallback JSON. A paleta e a identidade visual foram unificadas entre formatos e LODs; publicação não essencial e geometria/detalhe passaram a disputar o mesmo orçamento por frame. Três voos de 120 s tiveram 86–90 stalls >250 ms e intervalos medianos de aproximadamente 1,05 s. Num corredor equivalente, 0,5 s de cadência elevou os stalls de 87 para 104 e reduziu o intervalo mediano de 1,08 para 0,81 s; o ciclo de publicação está implicado, mas a operação dominante ainda requer perfil do commit/GPU/GC. O pacote binário funcional com sidecar foi 14,4% maior que JSON comprimido no recorte, e o piloto de malha não demonstrou ganho global de FPS. **Aceite pendente; Parte 01.4 aberta, 01.5–01.7 e Parte 02 bloqueadas.** Ver [relatório 01.4.7](PHASE_03_12_4_PART_04_7_REPORT.md).

A continuação 01.4.8 recebeu benchmark do desenvolvedor com 7,83 FPS e 16 stalls >250 ms em 30 s na qualidade balanceada; a memoização inicial não resolveu o problema. O coletor agora preserva como válida uma captura completa com telemetria esparsa, e a verificação de distância entre árvores deixou de percorrer a lista completa a cada candidato. Perfil do navegador, publicação granular e A/B pós-correção continuam pendentes. A Parte 01.4.8 começou pela correção da reconciliação seletiva: células espaciais e colisores agora preservam a montagem e evitam render de filhos quando a célula não mudou. Build aprovado; perfil, A/B de três repetições, orçamento global e piloto viário ainda pendentes. A fase e o aceite continuam abertos. Ver [relatório 01.4.8](PHASE_03_12_4_PART_04_8_REPORT.md).

O trace real de 21,89 s recebido em 20/12/2026 identificou sete tarefas >1 s, seis delas com 757–799 ms inclusivos de geração global de árvores durante o render React. Um piloto offline versionado agora publica as posições determinísticas dentro das páginas de vegetação dos três setores; as 5.626 posições do litoral conectado têm paridade exata com o amostrador original. Mudanças apenas de outras categorias conservam o array preparado; a topologia viária também evita recomposição quando as suas dependências não mudam. Minimapa e F3 receberam reutilização de SVG e modo de benchmark com painel oculto. O ensaio isolado mostra remoção do cálculo global da renderização, mas **não prova redução de stalls em gameplay**. Faltam A/B controlado no equipamento de referência, perfil de produção, publicação celular mais ampla, orçamento coordenado completo e validação visual/física. Aceite da Parte 01.4 permanece pendente; 01.5–01.7 e Parte 02 bloqueadas. Ver [relatório 01.4.8](PHASE_03_12_4_PART_04_8_REPORT.md).

A rodada 01.4.9 recebeu novo voo balanceado do desenvolvedor em 1920 × 1047: 10,76 FPS, 23 frames >250 ms e nenhum >1 s em 30 s. O arquivo `performance2` reproduz o trace antigo com source maps e não é evidência posterior. O cache agora emite deltas de páginas por célula/categoria, o orçamento existente coordena também admissão e preparação, workers reutilizam o DEM base e enviam blocos locais, e o benchmark exporta etapas separadas de composição, render React, geometria e colisores. Um piloto binário VCRD1 de uma página viária mostrou paridade exata, sem integração no gameplay. Ainda há publicação global `MapSector` e não existe A/B de voo após essas alterações; orçamento total de GPU/física e aceite continuam pendentes. Ver [relatório 01.4.9](PHASE_03_12_4_PART_04_9_REPORT.md). **Parte 01.4 aberta; 01.5–01.7 e Parte 02 bloqueadas.**

### Etapas seguintes da Parte 01 — planejadas, sem autorização de implementação

| Etapa | Escopo | Condição |
|---|---|---|
| 01.5 | Infraestrutura viária: classes, marcações, calçadas elevadas e cruzamentos | Somente após validação explícita da 01.4 |
| 01.6 | Placas, postes e preparação para iluminação noturna | Após 01.5 e benchmark |
| 01.7 | Matriz de deslocamento, voo, memória, artefatos e comparação A/B | Após integração visual; não substitui validação da 01.4 |

## 03.12.5 — Veículos de Emergência e Sistema Inicial de Aeronaves (em andamento, 17/12/2026)

Checkpoint autorizado em paralelo às pendências da 03.12.4. Integra modelos preparados da viatura policial e do helicóptero dos bombeiros ao protótipo F3, com LODs, física Rapier separada para aeronave, controles contextuais e HUD inicial. O aceite depende de inspeção visual dos modelos, ensaios completos de condução e voo, áudio/luzes, streaming em altitude e benchmarks controlados. A fase 03.12.4 e sua Parte 02 permanecem com o estado anterior. Ver [relatório 03.12.5](PHASE_03_12_5_REPORT.md).

### Segunda rodada da Parte 01.4 — 17/12/2026

Preparação viária movida para pool limitado de Web Workers, buffers transferíveis e cancelamento de resultados obsoletos. Colliders de edifícios divididos em lotes de 24 com admissão gradual. Comparação CPU de células 800/400/200 m registrada; grade publicada preservada. Material sólido de diagnóstico passa a funcionar em vias básicas e detalhadas. Causa do ruído branco, benchmarks de gameplay e aceite manual continuam pendentes. Partes 01.5–01.7 e Parte 02 seguem bloqueadas. Ver [relatório da segunda rodada](PHASE_03_12_4_PART_04_2_REPORT.md).

### Hotfix do carregamento da Parte 01.4 — 17/12/2026

A segunda rodada introduziu uma corrida entre a resposta do worker e a função de integração viária, causando `prepared is undefined` no início do jogo. O consumidor agora só monta após a preparação, a tarefa mantém seu próprio estado de ativação e a prontidão inicial aguarda estrada e física essenciais. O litoral conectado abriu em desenvolvimento e no preview de produção no navegador integrado; Firefox e percursos manuais ainda precisam de validação. Ver [relatório do hotfix](PHASE_03_12_4_PART_04_2_HOTFIX_REPORT.md). A Parte 01.4 continua em andamento e as etapas seguintes permanecem bloqueadas.

### Parte 01.4.3 — tela de carregamento e streaming

A nova tela usa a arte do helicóptero via manifesto local expansível, com seleção ponderada, fallback e transição após prontidão real. Cancelamento de worker ativo libera a CPU; o F3 mostra CPU e buffers dos workers. Validação de desempenho em movimento e diagnóstico do ruído branco permanecem pendentes. Ver [relatório 01.4.3](PHASE_03_12_4_PART_04_3_REPORT.md). Parte 02 e Partes 01.5–01.7 seguem bloqueadas.
