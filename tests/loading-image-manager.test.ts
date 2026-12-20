import { describe,expect,it } from 'vitest'
import { chooseLoadingImage,parseLoadingManifest } from '../src/interface/loading/LoadingImageManager'
const one={id:'a',src:'/assets/loading/a.webp',enabled:true,weight:1,position:'center'}
const two={id:'b',src:'/assets/loading/b.webp',enabled:true,weight:3,position:'right'}
describe('loading art manifest',()=>{
 it('accepts one image and avoids consecutive repeats when alternatives exist',()=>{
  const manifest=parseLoadingManifest({version:1,images:[one,two],rotationSeconds:10,transitionMs:600})
  expect(chooseLoadingImage([one],one.id,()=>0)?.id).toBe('a')
  expect(chooseLoadingImage(manifest.images,'a',()=>0)?.id).toBe('b')
  expect(chooseLoadingImage(manifest.images,'b',()=>0)?.id).toBe('a')
 })
 it('selects by weight and safely handles missing or invalid images',()=>{
  expect(chooseLoadingImage([one,two],undefined,()=>.1)?.id).toBe('a')
  expect(chooseLoadingImage([one,two],undefined,()=>.9)?.id).toBe('b')
  expect(chooseLoadingImage([])).toBeUndefined()
  expect(parseLoadingManifest({version:1,images:[{...one,src:'https://remote.invalid/a.webp'}]}).images).toHaveLength(0)
 })
})
