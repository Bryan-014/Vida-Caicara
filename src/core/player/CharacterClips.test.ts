import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { characterPose, createCharacterClips } from './CharacterClips'
import { CHARACTER_ANIMATIONS } from './CharacterCatalog'

function makeRig() {
  const root = new THREE.Group()
  for (const name of ['Hip','Pelvis','Waist','Spine01','Spine02','NeckTwist01','Head','L_Clavicle','R_Clavicle','L_Upperarm','R_Upperarm','L_Forearm','R_Forearm','L_Thigh','R_Thigh','L_Calf','R_Calf','L_Foot','R_Foot']) {
    const node = new THREE.Object3D()
    node.name = name
    root.add(node)
  }
  return root
}

describe('procedural skeletal clips', () => {
  it('provides the catalog and animates joints without moving the physics root', () => {
    const root = makeRig()
    const clips = createCharacterClips(root)
    expect([...clips.keys()]).toEqual(CHARACTER_ANIMATIONS)
    expect([...clips.values()].every(clip => clip.tracks.every(track => track.name.endsWith('.quaternion')))).toBe(true)
    const mixer = new THREE.AnimationMixer(root)
    mixer.clipAction(clips.get('walking')!).play()
    mixer.update(0.26)
    expect(root.position.length()).toBe(0)
    expect(root.getObjectByName('L_Thigh')!.quaternion.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.01)
    expect(root.getObjectByName('L_Upperarm')!.quaternion.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.5)
  })
  it('rejects incompatible rigs explicitly', () => {
    expect(() => createCharacterClips(new THREE.Group())).toThrow('Esqueleto incompatível')
  })
  it('keeps a narrow stance and relaxed arms throughout every clip', () => {
    for (const name of CHARACTER_ANIMATIONS) for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      const pose = characterPose(name, phase)
      expect(pose.L_Upperarm![2]).toBeLessThan(-1)
      expect(pose.R_Upperarm![2]).toBeGreaterThan(1)
      expect(pose.L_Thigh![2]).toBeLessThan(-0.15)
      expect(pose.R_Thigh![2]).toBeGreaterThan(0.15)
    }
  })
})
