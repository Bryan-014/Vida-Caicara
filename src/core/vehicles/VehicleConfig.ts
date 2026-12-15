export interface VehicleModelConfig {
  id: string; name: string; mass: number; halfWidth: number; halfLength: number
  wheelRadius: number; suspensionRest: number; wheels: [number, number, number][]
}
export const COMPACT: VehicleModelConfig = {
  id: 'compact-01', name: 'Compacto 01', mass: 1100, halfWidth: .85, halfLength: 2,
  wheelRadius: .31, suspensionRest: .32,
  wheels: [[-.79, 0, -1.3], [.79, 0, -1.3], [-.79, 0, 1.3], [.79, 0, 1.3]],
}
