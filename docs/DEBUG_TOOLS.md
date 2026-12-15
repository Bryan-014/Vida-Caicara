## Materiais terrestres — 03.12.1

F3 inclui “Materiais terrestres novos” (desligar compara as cores anteriores), “Máscara de cobertura sem detalhe” e camada “Cobertura territorial”. Mostra texturas, materiais do subsistema, VRAM estimada RGBA8+mipmaps e tempo CPU de criação do detalhe. Não são medições de VRAM/heap real. Blocos DEM/células e LOD continuam nos diagnósticos existentes. O botão “Olhar para baixo” respeita agora o modo de câmera. Os controles não alteram física e não persistem em armazenamento.

Ensaio sustentado manual: `/tools/browser/surface-benchmark.html`, 30 s + 60 s por repetição, três por condição; não executar tarefas de build/teste em paralelo. É comparação do material no motor atual, não restauração integral do motor anterior. [Roteiro e limitações](PHASE_03_12_1_REPORT.md).

# Ferramentas de depuração

F3 abre diagnósticos durante a sessão. F alterna voo com o painel aberto. M abre mapa; botão “Abrir mapa para teleporte” ativa seleção de debug por clique, centro ou coordenadas X/Z. Altitude pode seguir superfície, manter AGL ou ser personalizada. Água mapeada exige voo a pelo menos cinco metros AGL. Cancelar/timeout preservam a posição; retorno solicita novamente dados do local anterior.

O piloto mostra páginas por categoria, não municípios carregados: região, célula proprietária de 800 m, residentes, preparação, descarregadas, falhas, requisições, reserva aproximada de heap e tempo CPU. Reserva equivale a 4× bytes JSON e exclui base, GPU/Rapier e overheads. Rede/leitura/parse somam todas as respostas, inclusive recargas; não são tempo de parede nem memória residente.

HLOD, frustum, camadas, físicas, raster e benchmark preexistentes permanecem. Tiles têm estimativa própria de textura; contagens Three.js não são bytes. Comparador legado usa o conjunto atualmente residente e não representa o binário monolítico antigo durante streaming.

`/tools/browser/startup-harness.html` injeta HTTP 503 também em `/maps/streaming/`, além de perda WebGL. Desligar a injeção e tentar novamente permite retestar recuperação. Ferramentas em `tools/browser` não são entradas do build de produção.

Benchmark válido exige primeiro plano, resolução/preset/posição equivalentes, aquecimento e repetições sem builds/testes concorrentes. Janelas suspensas/subamostradas não são prova de desempenho. Cobertura regional/aceite: [Fase 04](PHASE_04_REPORT.md).

## Veículo experimental 03.12.3

F3 possui seção Veículos para Compacto 01: cor, limite de velocidade, spawn, remoção, reposicionamento e desvirar. Exibe rodas, suspensão, contato, posição, célula, gate territorial e último colisor real. E entra/sai, R desvira com F3 aberto. Teleporte exige sair do carro. [Relatório](PHASE_03_12_3_REPORT.md).

## Calibração veicular

F3 oferece limites experimentais para rolamento, resistência aerodinâmica, freio motor, freios e aderências. Mostra velocidade longitudinal/lateral, derrapagem e forças. Esses parâmetros afetam apenas o protótipo de debug da sessão.
