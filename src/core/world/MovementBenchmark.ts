import type { GameRuntime } from '../input/runtime'

export const MOVEMENT_SCENARIOS = {
  idle: { label: 'Jogador parado', seconds: 30, vehicle: 'none' },
  camera: { label: 'Rotação da câmera', seconds: 30, vehicle: 'none' },
  walk: { label: 'Caminhada', seconds: 60, vehicle: 'none' },
  run: { label: 'Corrida', seconds: 60, vehicle: 'none' },
  urban: { label: 'Condução urbana', seconds: 120, vehicle: 'car' },
  highway: { label: 'Condução rodoviária', seconds: 120, vehicle: 'car' },
  lowFlightShort: { label: 'Voo em baixa altitude (curto)', seconds: 30, vehicle: 'helicopter' },
  lowFlight: { label: 'Voo em baixa altitude', seconds: 120, vehicle: 'helicopter' },
  midFlight: { label: 'Voo em altitude intermediária', seconds: 120, vehicle: 'helicopter' },
  long: { label: 'Deslocamento prolongado', seconds: 300, vehicle: 'any' },
} as const
export type MovementScenario = keyof typeof MOVEMENT_SCENARIOS

/** Feeds the same runtime controls used by keyboard input and vehicle physics. */
export function applyMovementScenario(runtime: GameRuntime, scenario: MovementScenario, elapsedSeconds: number, deltaSeconds: number) {
  runtime.input.forward = 0; runtime.input.right = 0; runtime.input.sprint = false
  runtime.vehicle.pitchInput = 0; runtime.vehicle.rollInput = 0; runtime.vehicle.yawInput = 0; runtime.vehicle.climbInput = 0
  if (scenario === 'camera') runtime.camera.yaw += Math.min(deltaSeconds, .1) * .35
  if (scenario === 'walk' || scenario === 'run' || scenario === 'urban' || scenario === 'highway' || scenario === 'lowFlightShort' || scenario === 'lowFlight' || scenario === 'midFlight' || scenario === 'long') {
    runtime.input.forward = 1
    runtime.input.sprint = scenario === 'run'
  }
  if (scenario === 'urban') runtime.input.forward = elapsedSeconds % 12 < 9 ? .45 : 0
  if (scenario === 'lowFlightShort' || scenario === 'lowFlight' || scenario === 'midFlight' || (scenario === 'long' && runtime.vehicle.modelId === 'fire-helicopter')) {
    runtime.vehicle.pitchInput = .35
    // Altitude must be established manually before capture. No teleport or engine command is issued.
  }
}

export function movementScenarioError(runtime: GameRuntime, scenario: MovementScenario): string | null {
  const needed = MOVEMENT_SCENARIOS[scenario].vehicle
  if (needed === 'none' && runtime.vehicle.driving) return 'Saia do veículo antes deste cenário'
  if (needed === 'car' && (!runtime.vehicle.driving || runtime.vehicle.modelId === 'fire-helicopter')) return 'Entre em um carro antes deste cenário'
  if (needed === 'helicopter' && (!runtime.vehicle.driving || runtime.vehicle.modelId !== 'fire-helicopter')) return 'Entre no helicóptero e estabeleça a altitude antes da captura'
  return null
}

export function movementDistance(samples: ReadonlyArray<{ position: { x: number; z: number } }>): number {
  let meters = 0
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1].position, b = samples[i].position
    meters += Math.hypot(b.x - a.x, b.z - a.z)
  }
  return meters
}

export function movementProgressError(scenario: MovementScenario, meters: number): string | null {
  const minimum: Partial<Record<MovementScenario, number>> = { walk: 60, run: 100, urban: 200, highway: 400, lowFlightShort: 50, lowFlight: 200, midFlight: 250, long: 500 }
  const required = minimum[scenario] ?? 0
  return meters < required ? `Deslocamento insuficiente: ${meters.toFixed(0)} m de ${required} m` : null
}
