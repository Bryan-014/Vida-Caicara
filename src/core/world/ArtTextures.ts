import * as THREE from 'three'

export type ArtTexture = 'plaster' | 'brick' | 'concrete' | 'ceramic' | 'metal' | 'wood' | 'asphalt' | 'sidewalk' | 'grass' | 'dirt' | 'sand' | 'rock' | 'facades'
const entries = new Map<ArtTexture, { texture: THREE.Texture; users: number }>()
export function acquireArtTexture(kind: ArtTexture, ready: (texture: THREE.Texture) => void) {
  let entry = entries.get(kind)
  if (!entry) {
    const texture = new THREE.TextureLoader().load(`/textures/art/${kind}.png`, () => {
      if (entries.get(kind) === own) ready(texture)
    })
    texture.colorSpace = THREE.SRGBColorSpace
    texture.wrapS = texture.wrapT = kind === 'facades' ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
    texture.minFilter = kind === 'facades' ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter
    texture.magFilter = THREE.LinearFilter
    texture.generateMipmaps = kind !== 'facades'
    const own = { texture, users: 0 }
    entry = own
    entries.set(kind, own)
  }
  entry.users++
  ready(entry.texture)
  const own = entry
  return () => {
    own.users--
    queueMicrotask(() => { if (!own.users && entries.get(kind) === own) { own.texture.dispose(); entries.delete(kind) } })
  }
}
