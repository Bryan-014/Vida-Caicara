/** A geographic player below the DEM's lowest cell has left the playable surface. */
export function isBelowGeographicWorld(y: number, minimumTerrainElevation: number, marginMeters = 12): boolean {
  return Number.isFinite(y) && Number.isFinite(minimumTerrainElevation) && y < minimumTerrainElevation - marginMeters
}
