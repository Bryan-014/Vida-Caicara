import { afterEach, describe, expect, it, vi } from 'vitest'
import central from '../public/maps/sectors/matinhos-praia-central.json'
import expanded from '../public/maps/sectors/matinhos-urbano-expandido.json'
import { validateMapSector } from '../src/core/world/validateMapSector'
import { JsonMapLoader } from '../src/core/world/MapData'

afterEach(() => vi.unstubAllGlobals())
describe('map startup validation', () => {
  it.each([central, expanded])('accepts the actual generated sector $id', (sector) => expect(() => validateMapSector(sector, sector.id)).not.toThrow())
  it.each([
    { ...central, roads: null }, { ...central, coordinateSystem: 'EPSG:4326' },
    { ...central, spawn: [NaN, 0] }, { ...central, terrain: { ...central.terrain, elevationMeters: [0] } },
    { ...central, buildings: [{ footprint: [[0, Infinity]], height: 5 }] },
  ])('rejects malformed data before it reaches the renderer/physics', (sector) => expect(() => validateMapSector(sector, central.id)).toThrow('Dados geográficos inválidos'))
  it('distinguishes HTTP, invalid JSON, invalid schema and aborted downloads', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock)
    const load = () => new JsonMapLoader().loadSector(central.id)
    fetchMock.mockResolvedValue(new Response('unavailable', { status: 503 }))
    await expect(load()).rejects.toThrow('HTTP 503')
    fetchMock.mockResolvedValue(new Response('<html>Vite fallback</html>'))
    await expect(load()).rejects.toThrow('JSON válido')
    fetchMock.mockResolvedValue(new Response('{}'))
    await expect(load()).rejects.toThrow('Dados geográficos inválidos')
    fetchMock.mockRejectedValue(new DOMException('Aborted', 'AbortError'))
    await expect(load()).rejects.toMatchObject({ name: 'AbortError' })
  })
})
