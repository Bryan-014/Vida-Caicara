import { describe, expect, it, vi } from 'vitest'
import { normalizeSettings, readSettings, saveSettings } from '../src/shared/settings'
import { DEFAULT_SETTINGS } from '../src/shared/types/game'
import { createRenderProfile } from '../src/core/world/SpatialRendering'

describe('persisted settings compatibility', () => {
  it.each([null, [], 'bad', 4, {}, { graphicsQuality: 'invalid', cameraSensitivity: 'fast', visibilityDistanceMeters: Infinity }])('safely reads incompatible input %j', (value) => {
    const settings = normalizeSettings(value)
    expect(Number.isFinite(createRenderProfile(settings.graphicsQuality, settings.visibilityDistanceMeters).maxDistance)).toBe(true)
    expect(Number.isFinite(settings.cameraSensitivity)).toBe(true)
  })
  it('migrates a legacy quality without losing the map, camera or volume', () => {
    expect(normalizeSettings({ ...DEFAULT_SETTINGS, graphicsQuality: 'medium', worldMap: 'matinhos-urbano-expandido', preferredCamera: 'first-person', masterVolume: 0.2 })).toMatchObject({ graphicsQuality: 'balanced', worldMap: 'matinhos-urbano-expandido', preferredCamera: 'first-person', masterVolume: 0.2 })
  })
  it('clamps numeric preferences and rejects NaN/null', () => {
    expect(normalizeSettings({ visibilityDistanceMeters: -100, cameraSensitivity: 99, masterVolume: null })).toMatchObject({ visibilityDistanceMeters: 700, cameraSensitivity: 0.008, masterVolume: 0.7 })
    expect(normalizeSettings({ visibilityDistanceMeters: NaN }).visibilityDistanceMeters).toBe(2800)
  })
  it('preserves the original storage during migration and reports corrupt JSON', () => {
    const storage = { getItem: () => '{broken', setItem: vi.fn() }
    expect(readSettings(storage).notice).not.toBe('')
    expect(storage.setItem).not.toHaveBeenCalled()
  })
  it('handles blocked storage and preserves unknown keys on an explicit save', () => {
    expect(readSettings({ getItem: () => { throw new Error('SecurityError') } }).settings).toEqual(DEFAULT_SETTINGS)
    const storage = { getItem: () => '{"futureOption":42}', setItem: vi.fn() }
    expect(saveSettings(storage, DEFAULT_SETTINGS)).toBe('')
    expect(JSON.parse(storage.setItem.mock.calls[0][1])).toMatchObject({ futureOption: 42, schemaVersion: 1 })
    expect(saveSettings({ getItem: () => null, setItem: () => { throw new Error('QuotaExceeded') } }, DEFAULT_SETTINGS)).not.toBe('')
  })
  it('persists map width, orientation and independent layer switches', () => {
    const settings = normalizeSettings({ mapWidthMeters: 42000, mapOrientation: 'player', mapLayers: { roads: false } })
    expect(settings.mapWidthMeters).toBe(42000)
    expect(settings.mapOrientation).toBe('player')
    expect(settings.mapLayers.roads).toBe(false)
    expect(settings.mapLayers.water).toBe(true)
    expect(normalizeSettings({ mapWidthMeters: Infinity, mapOrientation: 'invalid' })).toMatchObject({ mapWidthMeters: DEFAULT_SETTINGS.mapWidthMeters, mapOrientation: 'north' })
  })
})
