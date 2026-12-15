import type { MapBuilding } from './MapData'
import { buildUrbanHierarchy, prepareBuilding, type PreparedBuilding, type UrbanGroup, type WorldOverride } from './Hlod'

export interface UrbanSnapshot {
  overrides: WorldOverride[] | undefined
  buildings: Map<MapBuilding, PreparedBuilding>
  parents: Map<string, { members: PreparedBuilding[]; groups: UrbanGroup[] }>
}
/** Pure snapshot update: only changed 800 m parents rebuild their 100 m leaves.
 * Identity is the version token for immutable downloaded features. Removed parents
 * and feature references are absent from the next snapshot, including reloads. */
export function updateUrbanSnapshot(previous: UrbanSnapshot | undefined, buildings: MapBuilding[], overrides?: WorldOverride[]): UrbanSnapshot {
  const reusable = previous?.overrides === overrides ? previous : undefined
  const authored = new Map((overrides ?? []).map(o => [o.buildingId, o]))
  const prepared = new Map<MapBuilding, PreparedBuilding>()
  const buckets = new Map<string, PreparedBuilding[]>()
  for (const building of buildings) {
    if (!building.footprint.length) continue
    const item = reusable?.buildings.get(building) ?? prepareBuilding(building, authored.get(building.id))
    prepared.set(building, item)
    const key = `${Math.floor(item.x / 800)}:${Math.floor(item.z / 800)}:800`
    const bucket = buckets.get(key) ?? []
    bucket.push(item); buckets.set(key, bucket)
  }
  const parents: UrbanSnapshot['parents'] = new Map()
  for (const [key, members] of buckets) {
    const old = reusable?.parents.get(key)
    if (old && old.members.length === members.length && members.every((item, i) => item === old.members[i])) parents.set(key, old)
    else parents.set(key, { members, groups: buildUrbanHierarchy(members.map(p => p.building), overrides).get(key)! })
  }
  return { overrides, buildings: prepared, parents }
}
