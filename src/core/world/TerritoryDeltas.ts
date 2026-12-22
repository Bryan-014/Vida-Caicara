import type { ResourcePayload, StreamCategory, StreamResource } from './WorldStreaming'

export interface TerritoryRecord {
  id: string
  cell: string
  category: StreamCategory
  version: string
  dependencies: readonly string[]
  payload: ResourcePayload
}
export type TerritoryDelta = { kind: 'add' | 'remove'; record: TerritoryRecord }
export interface TerritoryCategoryView { features: unknown[]; trees?: [number, number][] }

/** Persistent page ownership. Unchanged cells keep their record arrays and category views. */
export class TerritoryDeltaRegistry {
  private records = new Map<string, TerritoryRecord>()
  private cells = new Map<string, Map<StreamCategory, readonly TerritoryRecord[]>>()
  private order = new Map<string, number>()
  private categoryIds = new Map<StreamCategory, string[]>()
  private views = new Map<StreamCategory, TerritoryCategoryView>()
  private deltas: TerritoryDelta[] = []
  constructor(resources: StreamResource[], private sourceVersion: string, private treeVersion?: string) {
    resources.forEach((resource, index) => {
      this.order.set(resource.id, index)
      const ids = this.categoryIds.get(resource.category) ?? []
      ids.push(resource.id); this.categoryIds.set(resource.category, ids)
    })
  }
  cell(id: string) { return this.cells.get(id) }
  get(id: string) { return this.records.get(id) }
  add(resource: StreamResource, payload: ResourcePayload) {
    if (this.records.has(resource.id)) this.remove(resource.id)
    const record: TerritoryRecord = { id: resource.id, cell: resource.cell, category: resource.category,
      version: resource.sha256 ?? `${this.sourceVersion}:${resource.bytes}`, dependencies: resource.category === 'vegetation' && this.treeVersion ? [`treePilot:${this.treeVersion}`] : [], payload }
    this.records.set(resource.id, record)
    this.updateCell(record, true)
    this.views.delete(resource.category)
    this.deltas.push({ kind: 'add', record })
  }
  remove(id: string) {
    const record = this.records.get(id)
    if (!record) return
    this.records.delete(id)
    this.updateCell(record, false)
    this.views.delete(record.category)
    this.deltas.push({ kind: 'remove', record })
  }
  private updateCell(record: TerritoryRecord, adding: boolean) {
    const old = this.cells.get(record.cell)
    const next = new Map(old)
    const records = (old?.get(record.category) ?? []).filter(item => item.id !== record.id)
    if (adding) records.push(record)
    records.sort((a, b) => (this.order.get(a.id) ?? 0) - (this.order.get(b.id) ?? 0))
    if (records.length) next.set(record.category, records)
    else next.delete(record.category)
    if (next.size) this.cells.set(record.cell, next)
    else this.cells.delete(record.cell)
  }
  category(category: StreamCategory): TerritoryCategoryView {
    const cached = this.views.get(category)
    if (cached) return cached
    const payloads = (this.categoryIds.get(category) ?? []).map(id => this.records.get(id)?.payload).filter((payload): payload is ResourcePayload => !!payload)
    const view: TerritoryCategoryView = { features: payloads.flatMap<unknown>(payload => payload.features ?? []),
      trees: category === 'vegetation' && this.treeVersion ? payloads.flatMap(payload => payload.treePilot?.positions ?? []) : undefined }
    this.views.set(category, view)
    return view
  }
  drain(): TerritoryDelta[] { return this.deltas.splice(0) }
  clear() { this.records.clear(); this.cells.clear(); this.views.clear(); this.deltas.length = 0 }
}
