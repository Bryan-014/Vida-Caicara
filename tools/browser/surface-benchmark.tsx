// Development-only controlled comparison. No persisted preferences or production route.
import { StrictMode,useCallback,useRef,useState } from 'react'
import { createRoot } from 'react-dom/client'
import { GameWorld,type RenderDiagnostics } from '../../src/core/GameWorld'
import { createRuntime } from '../../src/core/input/runtime'
import { DEFAULT_SETTINGS,type WorldMapId } from '../../src/shared/types/game'
import { sampleTerrainSurfaceElevation } from '../../src/core/world/RoadGeometry'
import type { MapSector } from '../../src/core/world/MapData'
import { beginTeleport,destinationFor } from '../../src/core/world/Teleport'
const scenarios=['solo','100m','500m','1000m','3000m','5500m','rapido','altitude','rotacao','teleportes']
const maps:WorldMapId[]=['litoral-conectado','matinhos-praia-central','matinhos-urbano-expandido']
function Benchmark(){
 const runtime=useRef(createRuntime('third-person',{...DEFAULT_SETTINGS,visibilityDistanceMeters:6500})).current
 const sector=useRef<MapSector|null>(null),capture=useRef<any>(null),allRows=useRef<any[]>([])
 const [map,setMap]=useState<WorldMapId>(maps[0]),[scenario,setScenario]=useState('3000m'),[status,setStatus]=useState('Pronto'),[rows,setRows]=useState<any[]>([]),[running,setRunning]=useState(false)
 const onSectorChange=useCallback((s:MapSector|null)=>{sector.current=s},[])
 function pose(name:string){
  const s=sector.current;if(!s)return
  const [x,n]=s.spawn??[0,0],height=name==='solo'?1.05:parseInt(name)||1000
  runtime.input.forward=0;runtime.input.right=0;runtime.debug.vertical=0
  runtime.camera.yaw=0;runtime.camera.pitch=name==='solo'?.18:1.2;runtime.debug.speed=50
  const d=destinationFor(s,x,-n,height===1.05?'surface':'custom',height,runtime.player.position)
  runtime.debug.fly=height!==1.05
  beginTeleport(runtime.teleport,d)
 }
 function start(matrix:boolean){
  const jobs=matrix?maps.flatMap(m=>scenarios.flatMap(s=>[false,true].map(raster=>({map:m,scenario:s,raster})))):[false,true].flatMap(raster=>[1,2,3].map(rep=>({map,scenario,raster,rep})))
  allRows.current=[];setRows([]);setRunning(true);capture.current={jobs,index:0,start:0,samples:[],hidden:false,action:0};setStatus('Preparando comparação')
 }
 function collect(stats:RenderDiagnostics){
  const c=capture.current;if(!c)return
  const job=c.jobs[c.index]
  if(sector.current?.id!==job.map){if(map!==job.map)setMap(job.map);return}
  if(!c.start){runtime.surfaces.enabled=job.raster;pose(job.scenario);c.start=performance.now();c.samples=[];c.hidden=false;c.action=0;return}
  const t=(performance.now()-c.start)/1000;c.hidden ||= document.visibilityState!=='visible'
  setStatus(`${c.index+1}/${c.jobs.length} · ${job.map} · ${job.scenario} · ${job.raster?'materiais novos':'cores anteriores'} · ${t.toFixed(0)} / 90 s`)
  if(t>=30){
   if(job.scenario==='rapido'){runtime.input.forward=1;runtime.camera.yaw=(t-30)*.4}
   if(job.scenario==='rotacao')runtime.camera.yaw=(t-30)*1.2
   const action=Math.floor((t-30)/3)
   if(['altitude','teleportes'].includes(job.scenario)&&action>c.action){c.action=action;const s=sector.current!,[x,n]=s.spawn??[0,0];try{beginTeleport(runtime.teleport,destinationFor(s,x+(job.scenario==='teleportes'?action%2*300:0),-n,'custom',job.scenario==='altitude'?(action%2?5500:100):1000,runtime.player.position))}catch{}}
   c.samples.push({fps:stats.fpsAverage,frameMs:stats.frameTimeMs,p95WindowMs:stats.frameTimeP95Ms,calls:stats.drawCallsPerFrame,triangles:stats.trianglesPerFrame,tiles:runtime.surfaces.textures,bytes:runtime.surfaces.estimatedBytes,proxies:stats.hlod?.proxies??0,cpuSubmitMs:stats.cpuRenderSubmitMs})
  }
  if(t<90)return
  const average=(key:string)=>c.samples.reduce((s:number,row:any)=>s+row[key],0)/c.samples.length
  const row={...job,samples:c.samples.length,valid:c.samples.length>=100&&!c.hidden&&runtime.teleport.status==='complete',hidden:c.hidden,...Object.fromEntries(['fps','frameMs','p95WindowMs','calls','triangles','tiles','bytes','proxies','cpuSubmitMs'].map(k=>[k,average(k)])),teleportMs:runtime.teleport.preparationMs,teleportStatus:runtime.teleport.status,textureLoadAccumulatedMs:runtime.raster.loadMs,position:{...runtime.player.position},yaw:runtime.camera.yaw,pitch:runtime.camera.pitch,viewport:[1280,720],dpr:stats.pixelRatio,quality:'balanced',visibility:6500,warmupSeconds:30,collectionSeconds:60,userAgent:navigator.userAgent}
  allRows.current.push(row);setRows([...allRows.current]);runtime.input.forward=0;c.start=0;c.index++
  if(c.index===c.jobs.length){capture.current=null;setRunning(false);setStatus('Concluído')}
 }
 return <><div id="controls"><label>Mapa<select disabled={running} value={map} onChange={e=>setMap(e.target.value as WorldMapId)}>{maps.map(m=><option key={m}>{m}</option>)}</select></label><label>Cenário<select disabled={running} value={scenario} onChange={e=>setScenario(e.target.value)}>{scenarios.map(s=><option key={s}>{s}</option>)}</select></label><button disabled={running} onClick={()=>start(false)}>Comparar · 3 repetições</button><button disabled={running} onClick={()=>start(true)}>Matriz completa</button><button onClick={()=>{capture.current=null;runtime.input.forward=0;setRunning(false);setStatus('Interrompido')}}>Parar</button><span role="status">{status}</span></div>
 <div id="scene"><GameWorld key={map} runtime={runtime} mode="third-person" quality="balanced" paused={false} worldMap={map} diagnosticsEnabled onDiagnostics={collect} diagnosticDpr={1} onSectorChange={onSectorChange}/></div>
 <details><summary>Resultados</summary><pre id="results">{JSON.stringify(rows)}</pre></details><p id="last">{JSON.stringify(rows.at(-1)??{})}</p></>
}
createRoot(document.getElementById('root')!).render(<StrictMode><Benchmark/></StrictMode>)
