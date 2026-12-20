# Integração do personagem Human 3D — 17/12/2026

## Diagnóstico do arquivo recebido

O arquivo original foi preservado em `public/models/characters/human-3d-model-original.glb` (33.775.244 bytes). É um glTF 2.0 gerado por Tripo, com uma malha, um material PBR, uma textura JPEG 4096 × 4096, 411.274 vértices e 796.669 triângulos. A malha contém atributos `JOINTS_0` e `WEIGHTS_0`; existe uma armature com 31 ossos de deformação. Alguns nós de articulação, como `L_Upperarm` e `L_Thigh`, são transformações ancestrais dos ossos de deformação e não aparecem em `skin.joints`. O arquivo não contém clipes de animação.

Os limites geométricos locais são X −0,0855…0,0855, Y 0…0,9923 e Z −0,5…0,5. O nó exportado converte os eixos; a cena é normalizada para 1,75 m de altura e apoiada no mesmo ponto visual do personagem anterior. A pose original é aberta, com braços levantados lateralmente e pernas afastadas. Foi corrigida por rotações adicionais de ombros e coxas, sem alterar a geometria ou os pesos.

## Arquitetura e animações

`CharacterCatalog.ts` registra o modelo novo e o fallback procedural. `SkinnedCharacter.tsx` carrega o GLB uma vez, clona o esqueleto por instância, monta um `AnimationMixer` estável e mantém o `RigidBody`/`CapsuleCollider` em `Player.tsx` como fonte de movimento. Falha de carregamento ou esqueleto incompatível mantém o visual procedural e apresenta o erro no F3.

`CharacterClips.ts` constrói clipes sobre a pose de repouso, convertendo rotações globais desejadas para o espaço local de cada articulação. As trilhas animam apenas quaternions; não incluem root motion. O controlador físico seleciona idle, caminhada, corrida, salto, queda e aterrissagem como antes. Há transições com crossfade de 0,18 s (0,08 s no pouso) e a taxa da locomoção acompanha a velocidade física. Caminhar para trás, strafe e giro têm clipes procedurais disponíveis para inspeção no F3, mas o controlador atual não distingue essas direções em estados próprios. Sprint usa o estado `running`, como antes; `jump start` e `jump air` não são estados separados na arquitetura atual. Não há animações veiculares específicas.

O F3 mostra modelo, animação, movimento, velocidade física, taxa de reprodução, ossos, triângulos e clipes. Permite visualizar clipes individualmente e trocar para o fallback. O visual continua oculto em primeira pessoa ou ao dirigir, conforme o fluxo anterior.

## Desempenho e validação

O GLB adiciona aproximadamente 797 mil triângulos por frame e uma textura 4K. Em observações pontuais no cenário demonstrativo, o contador do renderer mostrou cerca de 801 mil triângulos/frame com o novo modelo e 5,7 mil com o fallback. O custo GPU observado foi aproximadamente 5–6 ms/frame com o GLB e 4–5 ms/frame com o fallback. São amostras exploratórias, **não** um benchmark A/B controlado; não servem para atribuir uma diferença precisa de FPS. O modelo original é caro para mobile e para futuros NPCs. É necessária uma variante otimizada com LOD e compressão de textura antes de uso em grande escala, preservando este original.

O build de produção passou. O cenário demonstrativo foi aberto no navegador de desenvolvimento e no preview de produção; o GLB apareceu orientado, com pose de repouso corrigida. A caminhada foi inspecionada pelo F3 e pelo controle W; o deslocamento físico e a velocidade apareceram no diagnóstico. O salto físico e a câmera em primeira pessoa foram verificados no preview; a cabeça não obstruiu a vista. A entrada no Compacto 01 ocultou o personagem e a saída restaurou o visual. A troca para o fallback também foi verificada no navegador. A validação completa em todos os mapas, terrenos inclinados, demais veículos e mobile continua pendente. Não declarar aprovação visual/final a partir destas observações.

Testes executados: `npm test -- --run` (196/196), `.venv-geo/bin/python -m unittest discover -s tools/geo-pipeline -p 'test_*.py'` (42/42), `npm run build` (aprovado, aviso preexistente de chunk grande). Dois testes novos verificam catálogo, trilhas sem root motion e rejeição de rig incompatível.

## Como adicionar outro personagem

1. Preservar o GLB original em `public/models/characters/` e adicionar uma entrada a `CharacterCatalog.ts`.
2. Garantir transformações com nomes compatíveis aos ossos usados por `CharacterClips.ts` ou fornecer um mapeamento de ossos e clipes próprio.
3. Conferir escala, eixo frontal, pose de repouso, pesos e deformações no F3 antes de habilitar no jogo.
4. Medir triângulos, textura, memória e frame time no mapa aberto e preparar LOD para NPCs/mobile.

Limites conhecidos: não há Blender instalado neste ambiente; a correção de pose foi feita sobre o esqueleto existente, sem re-rigging. A qualidade do skinning em poses extremas, contato dos pés, corrida longa e transições em terrenos inclinados ainda precisa de inspeção e eventual ajuste manual em Blender. Os clipes procedurais preservam os comportamentos já existentes, mas não substituem uma biblioteca autoral de animações.
