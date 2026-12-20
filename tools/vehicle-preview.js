import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const model=new URLSearchParams(location.search).get('model')==='helicopter'?'helicopter':'police'
const url=`/models/vehicles/${model}-lod0.glb`
const scene=new THREE.Scene();scene.background=new THREE.Color('#8daeb6')
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,1000)
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace
document.body.appendChild(renderer.domElement)
scene.add(new THREE.HemisphereLight('#ffffff','#666f73',2.2))
const sun=new THREE.DirectionalLight('#fff7e5',2);sun.position.set(8,14,7);scene.add(sun)
const ground=new THREE.Mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:'#8c9798'}));ground.rotation.x=-Math.PI/2;ground.position.y=-.35;scene.add(ground)
new GLTFLoader().load(url,({scene:asset})=>{
  const part=new URLSearchParams(location.search).get('part')
  if(part)asset.children.forEach(child=>{child.visible=child.name===part})
  const box=new THREE.Box3().setFromObject(asset),center=box.getCenter(new THREE.Vector3())
  const scale=model==='police'?5:13
  const wrap=new THREE.Group();wrap.rotation.y=model==='police'?Math.PI:-Math.PI/2
  asset.scale.setScalar(scale);asset.position.set(-center.x*scale,-box.min.y*scale-.3,-center.z*scale);wrap.add(asset);scene.add(wrap)
  camera.position.set(model==='police'?4:8,model==='police'?2.8:5,model==='police'?-5:-10)
  const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,model==='police'?1:2,0);controls.update()
  document.getElementById('status').textContent=`${model} · ${url}`
  renderer.setAnimationLoop(()=>{if(new URLSearchParams(location.search).has('spin')){const rotor=asset.getObjectByName('MainRotor');if(rotor)rotor.rotation.y+=.08}controls.update();renderer.render(scene,camera)})
},undefined,e=>{document.getElementById('status').textContent=String(e)})
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)})
