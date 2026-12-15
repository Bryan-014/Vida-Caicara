"""Pure functions for the projected-metre to local-sector coordinate conversion."""

def local_xy(x: float, y: float, origin_x: float, origin_y: float) -> list[float]:
    """Convert projected UTM coordinates to Three.js x/z metres from local origin."""
    return [round(x - origin_x, 3), round(y - origin_y, 3)]
