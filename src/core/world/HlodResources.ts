/** Bounded, cancellable demand queue. Resources are owned here, not by React/R3F. */
export class HlodResourceCache<T> {
  private entries = new Map<string, T>()
  private pending = new Map<string, () => T>()
  private wanted = new Set<string>()
  buildMs = 0
  constructor(readonly capacity: number, private dispose: (value: T) => void) {
    if (capacity < 1) throw new RangeError('Resource capacity must be positive')
  }
  request(requests: Map<string, () => T>) {
    this.wanted = new Set(requests.keys())
    for (const key of this.pending.keys()) if (!requests.has(key)) this.pending.delete(key)
    for (const [key, create] of requests) if (!this.entries.has(key)) this.pending.set(key, create)
    this.trim()
  }
  get(key: string) {
    const value = this.entries.get(key)
    if (value !== undefined) { this.entries.delete(key); this.entries.set(key, value) }
    return value
  }
  process(maxBuilds = 2, budgetMs = 4, execute: (create:()=>T)=>T|undefined = create=>create()) {
    if (!this.pending.size) return 0
    const started = performance.now()
    let built = 0
    for (const [key, create] of this.pending) {
      if (built >= maxBuilds || performance.now() - started >= budgetMs) break
      if (this.entries.size >= this.capacity) {
        const evict = [...this.entries.keys()].find(k => !this.wanted.has(k))
        if (evict === undefined) break
        this.dispose(this.entries.get(evict)!); this.entries.delete(evict)
      }
      const value = execute(create)
      if(value===undefined)break
      this.entries.set(key, value); this.pending.delete(key); built++
    }
    this.buildMs += performance.now() - started
    return built
  }
  private trim() {
    for (const [key, value] of this.entries) {
      if (this.entries.size <= this.capacity) break
      if (!this.wanted.has(key)) { this.dispose(value); this.entries.delete(key) }
    }
  }
  get size() { return this.entries.size }
  get queued() { return this.pending.size }
  clear() {
    for (const value of this.entries.values()) this.dispose(value)
    this.entries.clear(); this.pending.clear(); this.wanted.clear()
  }
}
