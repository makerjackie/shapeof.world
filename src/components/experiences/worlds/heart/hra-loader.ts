import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import heartHraUrl from './data/heart-hra.glb?url'
import type { CardiacPartId } from './model'

export interface HraHeartMount {
  group: THREE.Group
  pickables: THREE.Object3D[]
  dispose: () => void
}

function mapHraNodeToPart(name: string): CardiacPartId | null {
  const lower = name.toLowerCase()
  if (lower.includes('left_ventricle')) return 'lv'
  if (lower.includes('right_ventricle')) return 'rv'
  if (lower.includes('left_cardiac_atrium')) return 'la'
  if (lower.includes('right_cardiac_atrium')) return 'ra'
  if (lower.includes('interventricular_septum')) return 'septum'
  if (lower.includes('aortic_valve')) return 'aortic'
  if (lower.includes('pulmonary_valve')) return 'pulmonary'
  if (lower.includes('mitral_valve')) return 'mitral'
  if (lower.includes('tricuspid_valve')) return 'tricuspid'
  return null
}

/**
 * Loads the real HuBMAP Human Reference Atlas Visible Human Female Heart GLB
 * (CC BY 4.0, 1.04 MB, 59,163 triangles, plain glTF 2.0 with zero decoder).
 * Normalizes scale FIRST, then translates by -center * scale so the real organ
 * lands dead-center inside our hero space.
 */
export function loadHraHeart(
  materials: {
    lvMat: THREE.Material
    rvMat: THREE.Material
    septumMat: THREE.Material
    raMat: THREE.Material
    laMat: THREE.Material
    valveMat: THREE.Material
  },
  onLoaded: (mount: HraHeartMount) => void,
  onError?: (err: unknown) => void,
): { cancel: () => void } {
  let cancelled = false
  const loader = new GLTFLoader()

  loader.load(
    heartHraUrl,
    (gltf) => {
      if (cancelled) {
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) obj.geometry.dispose()
        })
        return
      }

      const root = gltf.scene
      root.updateMatrixWorld(true)
      const box = new THREE.Box3().setFromObject(root)
      const size = new THREE.Vector3()
      const center = new THREE.Vector3()
      box.getSize(size)
      box.getCenter(center)

      const maxDim = Math.max(size.x, size.y, size.z, 1e-4)
      const scale = 2.02 / maxDim

      // Put raw model inside an inner offset group (translate BEFORE parent scales!)
      const inner = new THREE.Group()
      root.position.set(-center.x, -center.y, -center.z)
      inner.add(root)
      inner.scale.setScalar(scale)

      const wrapper = new THREE.Group()
      wrapper.name = 'hra-heart-normalized'
      wrapper.add(inner)
      wrapper.position.set(-0.04, 0.02, 0.02)

      const pickables: THREE.Object3D[] = []
      root.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return
        const name = obj.name || obj.parent?.name || ''
        const part = mapHraNodeToPart(name)
        if (part) {
          obj.userData.partId = part
          pickables.push(obj)
        }
        const lower = name.toLowerCase()
        if (lower.includes('valve')) obj.material = materials.valveMat
        else if (lower.includes('left_ventricle') || lower.includes('papillary_muscle_of_left')) obj.material = materials.lvMat
        else if (lower.includes('right_ventricle') || lower.includes('papillary_muscle_of_right')) obj.material = materials.rvMat
        else if (lower.includes('septum')) obj.material = materials.septumMat
        else if (lower.includes('left_cardiac_atrium')) obj.material = materials.laMat
        else if (lower.includes('right_cardiac_atrium')) obj.material = materials.raMat
        else obj.material = materials.lvMat
      })

      onLoaded({
        group: wrapper,
        pickables,
        dispose: () => {
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh) obj.geometry.dispose()
          })
        },
      })
    },
    undefined,
    (err) => {
      if (!cancelled) onError?.(err)
    },
  )

  return {
    cancel: () => {
      cancelled = true
    },
  }
}
