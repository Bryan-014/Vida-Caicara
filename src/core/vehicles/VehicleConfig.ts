export interface VehicleModelConfig {
  id: string; name: string; mass: number; halfWidth: number; halfLength: number
  wheelRadius: number; suspensionRest: number; wheels: [number, number, number][]
  category: 'ground'|'helicopter'; model?: string; scale?: number
}
export const COMPACT: VehicleModelConfig = {
  id: 'compact-01', name: 'Compacto 01', mass: 1100, halfWidth: .85, halfLength: 2,
  wheelRadius: .31, suspensionRest: .32,
  wheels: [[-.79, 0, -1.3], [.79, 0, -1.3], [-.79, 0, 1.3], [.79, 0, 1.3]],
  category:'ground',
}
export const POLICE: VehicleModelConfig = {
  ...COMPACT,id:'police-suv',name:'Viatura policial',mass:1800,halfWidth:1.05,halfLength:2.15,
  wheelRadius:.36,wheels:[[-.86,0,-1.35],[.86,0,-1.35],[-.86,0,1.35],[.86,0,1.35]],
  model:'/models/vehicles/police-lod0.glb',scale:5,
}
export const FIRE_HELICOPTER: VehicleModelConfig = {
  id:'fire-helicopter',name:'Helicóptero dos bombeiros',category:'helicopter',mass:2600,
  halfWidth:1.15,halfLength:5.8,wheelRadius:0,suspensionRest:0,wheels:[],
  model:'/models/vehicles/helicopter-lod0.glb',scale:13,
}
export const VEHICLES = [COMPACT,POLICE,FIRE_HELICOPTER] as const
export function vehicleDefinition(id:string):VehicleModelConfig {return VEHICLES.find(v=>v.id===id)??COMPACT}
