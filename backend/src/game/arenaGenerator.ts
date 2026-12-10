export const GRID_SIZE = 15;

export const SPAWN_POINTS: Array<{ x: number; y: number }> = [
  { x: 1, y: 1 },
  { x: 13, y: 13 },
  { x: 13, y: 1 },
  { x: 1, y: 13 },
  { x: 7, y: 1 },
  { x: 7, y: 13 },
  { x: 1, y: 7 },
  { x: 13, y: 7 },
];

/**
 * Generates a balanced 15x15 grid:
 * 0 = empty, 1 = indestructible wall, 2 = destructible crate.
 * Guarantees 3-cell safe L-shaped pockets around all 8 spawn slots.
 */
export function generateArenaGrid(crateDensity = 0.62): number[][] {
  const grid: number[][] = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => 0),
  );

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (x === 0 || y === 0 || x === GRID_SIZE - 1 || y === GRID_SIZE - 1) {
        grid[y][x] = 1;
      } else if (x % 2 === 0 && y % 2 === 0) {
        grid[y][x] = 1;
      }
    }
  }

  const protectedCells = new Set<string>();
  for (const sp of SPAWN_POINTS) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = sp.x + dx;
        const ny = sp.y + dy;
        if (nx > 0 && ny > 0 && nx < GRID_SIZE - 1 && ny < GRID_SIZE - 1) {
          protectedCells.add(`${nx},${ny}`);
        }
      }
    }
  }

  for (let y = 1; y < GRID_SIZE - 1; y++) {
    for (let x = 1; x < GRID_SIZE - 1; x++) {
      if (grid[y][x] !== 0) continue;
      if (protectedCells.has(`${x},${y}`)) continue;
      if (Math.random() < crateDensity) {
        grid[y][x] = 2;
      }
    }
  }

  return grid;
}
