import * as T from 'three'

/** The ground grids are indexed by column, then row, with two triangles per
 * cell. Reorder whole cells once. Keep every vertex, normal and triangle.
 * Updating groups never uploads a new vertex or index buffer. */
export function visibleGrid(grid: T.BufferGeometry, columns: number, rows: number, tileWidth: number, tileHeight: number, reflection = false) {
  const index = grid.getIndex()!.array, source = index.slice()
  const positions = grid.getAttribute('position')
  const point = new T.Vector3()
  const tiles: { start: number; count: number; box: T.Box3 }[] = []
  let offset = 0
  for (let x = 0; x < columns; x += tileWidth) {
    for (let y = 0; y < rows; y += tileHeight) {
      const a = Math.min(x + tileWidth, columns), b = Math.min(y + tileHeight, rows)
      const start = offset, box = new T.Box3()
      for (let i = x; i <= a; i++) {
        for (let j = y; j <= b; j++) box.expandByPoint(point.fromBufferAttribute(positions, i * (rows + 1) + j))
        if (i < a) {
          index.set(source.subarray((i * rows + y) * 6, (i * rows + b) * 6), offset)
          offset += (b - y) * 6
        }
      }
      // The lake shader reflects vertices across y=0. Share one conservative
      // bound and one index list between the sky and its reflection.
      if (reflection) {
        const high = Math.max(Math.abs(box.max.y), Math.abs(box.min.y))
        box.min.y = -high
        box.max.y = high
      }
      tiles.push({ start, count: offset - start, box })
    }
  }
  const cameraMatrix = new T.Matrix4(), frustum = new T.Frustum()
  return (camera: T.PerspectiveCamera) => {
    frustum.setFromProjectionMatrix(cameraMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    grid.clearGroups()
    for (const { box, start, count } of tiles) {
      if (!frustum.intersectsBox(box)) continue
      const previous = grid.groups[grid.groups.length - 1]
      if (previous && previous.start + previous.count === start) previous.count += count
      else grid.addGroup(start, count, 0)
    }
  }
}
