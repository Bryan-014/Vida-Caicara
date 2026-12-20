/** Verified against OSM centerlines in the published EPSG:31982 corridor sector. */
export const URBAN_PILOTS = [
  { id: 'residential', label: 'Rua Benvenuto Gussi', region: 'matinhos', latitude: -25.81897165, longitude: -48.53802313, x: 716.65, z: -874.48, yaw: 0 },
  { id: 'avenue', label: 'Av. Juscelino Kubitschek', region: 'matinhos', latitude: -25.822151, longitude: -48.540357, x: 475.6, z: -528.6, yaw: Math.PI / 2 },
  { id: 'transition', label: 'Av. Atlântica · praia', region: 'matinhos', latitude: -25.832528, longitude: -48.536758, x: 815, z: 628, yaw: Math.PI },
  { id: 'guaratuba', label: 'Rod. Elísio P. Alves Filho · Guaratuba', region: 'guaratuba', latitude: -25.7737423, longitude: -48.5759131, x: -2991.254, z: -5958.632, yaw: Math.PI / 2 },
] as const
