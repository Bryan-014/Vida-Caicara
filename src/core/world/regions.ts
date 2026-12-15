export type ConnectionType = 'road' | 'street' | 'trail' | 'pedestrian' | 'maritime'
export interface RegionConnection { to: string; type: ConnectionType; label?: string }
export interface WorldRegion { id: string; name: string; island: boolean; connections: RegionConnection[] }
/** Region graph is metadata only; sectors can be loaded independently in later phases. */
export const INITIAL_REGIONS: WorldRegion[] = [
  { id: 'matinhos', name: 'Matinhos', island: false, connections: [
    { to: 'guaratuba', type: 'road' }, { to: 'pontal-do-parana', type: 'road' }, { to: 'paranagua', type: 'road' },
  ] },
  { id: 'guaratuba', name: 'Guaratuba', island: false, connections: [{ to: 'matinhos', type: 'road' }] },
  { id: 'pontal-do-parana', name: 'Pontal do Paraná', island: false, connections: [{ to: 'matinhos', type: 'road' }, { to: 'ilha-do-mel', type: 'maritime' }] },
  { id: 'paranagua', name: 'Paranaguá', island: false, connections: [{ to: 'matinhos', type: 'road' }, { to: 'ilha-do-mel', type: 'maritime' }] },
  { id: 'ilha-do-mel', name: 'Ilha do Mel', island: true, connections: [{ to: 'pontal-do-parana', type: 'maritime' }, { to: 'paranagua', type: 'maritime' }] },
]
