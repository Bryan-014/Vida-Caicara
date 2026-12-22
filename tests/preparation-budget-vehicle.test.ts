import { expect, it } from 'vitest'
import { PreparationBudget, VEHICLE_GEOMETRY_HEADROOM, WORLD_RESOURCE_LIMITS } from '../src/core/world/PreparationBudget'

it('retains enough geometry capacity for a vehicle after optional world preparation', () => {
  const budget = new PreparationBudget()
  const normal = budget.reserve({ geometries: WORLD_RESOURCE_LIMITS.geometries - VEHICLE_GEOMETRY_HEADROOM })
  expect(normal).toBeTypeOf('function')
  expect(budget.reserve({ geometries: 1 })).toBeUndefined()
  const vehicle = budget.reserve({ geometries: VEHICLE_GEOMETRY_HEADROOM, colliders: 2 }, false, true)
  expect(vehicle).toBeTypeOf('function')
  vehicle?.(); normal?.()
  expect(budget.used.geometries).toBe(0)
})

it('spreads optional detail work and territorial publication across frames', () => {
  const budget = new PreparationBudget()
  expect(budget.run(1, () => 'structure')?.value).toBe('structure')
  expect(budget.run(1, () => 'publication', false, 'publication')).toBeUndefined()
  expect(budget.run(1, () => 'detail', false, 'detail')).toBeUndefined()
  expect(budget.run(2, () => 'publication', false, 'publication')?.value).toBe('publication')
  expect(budget.run(2, () => 'structure')).toBeUndefined()
  expect(budget.run(3, () => 'detail', false, 'detail')?.value).toBe('detail')
})

it('coordinates page admission with geometry and publication while allowing urgent physics preparation', () => {
  const budget = new PreparationBudget()
  expect(budget.run(1, () => 'geometry')?.value).toBe('geometry')
  expect(budget.run(1, () => 'pages', false, 'streaming')).toBeUndefined()
  expect(budget.run(2, () => 'pages', false, 'streaming')?.value).toBe('pages')
  expect(budget.run(2, () => 'publication', false, 'publication')).toBeUndefined()
  expect(budget.run(3, () => 'geometry')?.value).toBe('geometry')
  expect(budget.run(3, () => 'urgent pages', true, 'streaming')?.value).toBe('urgent pages')
})
