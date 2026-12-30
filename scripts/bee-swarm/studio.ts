/** Render only inside the local bake script. Reuse the mesh, articulation and modifiers in the live scene. */
import * as T from 'three'
import { workerMesh } from '../../src/components/experiences/worlds/bee-swarm/worker'
import { veinTexture, wingMesh } from '../../src/components/experiences/worlds/bee-swarm/wing'
import { workerLight } from '../../src/components/experiences/worlds/bee-swarm/light'

export function photograph() {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  renderer.setClearColor(0, 0)
  const scene = new T.Scene(), camera = new T.OrthographicCamera(-10,10,10,-10,1,100)
  camera.position.z = 40
  const shaders = workerLight(veinTexture()), group = new T.Group()
  group.add(new T.Mesh(workerMesh('scout'), shaders.body), new T.Mesh(wingMesh(true), shaders.wing))
  scene.add(group)
  renderer.setSize(1000, 1000, false)
  group.rotation.set(.078,-.19,-.46)
  shaders.uniforms.uOpen.value = .092
  renderer.render(scene,camera)
  const detail = renderer.domElement.toDataURL('image/png')
  const faces = renderer.info.render.triangles
  // Four local surface slopes, four different poses for each. Cell centres
  // coincide with the origin used for the live worker on the dance floor.
  const tile = 304
  renderer.setSize(tile * 4, tile * 4, false)
  renderer.autoClear = false
  renderer.clear()
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
    const u = shaders.uniforms
    u.uTime.value = i * 1.7 + j * 2.53
    u.uOpen.value = [-.13,.02,.23,1.025][i]
    u.uWalk.value = j === 3 ? .75 : .2
    u.uGain.value = 1.05
    group.rotation.set([.18,-.16,.32,.41][i], [.03,-.69,.69,1.25][j], 0, 'YXZ')
    renderer.setViewport(i * tile, (3 - j) * tile,tile,tile)
    renderer.render(scene,camera)
  }
  const atlas = renderer.domElement.toDataURL('image/png')
  camera.left = camera.bottom = -12
  camera.right = camera.top = 12
  camera.updateProjectionMatrix()
  renderer.clear()
  // The other atlas is exposed through several instants of a wing stroke.
  // The exoskeleton gets a single exposure, preserving the abdominal rings.
  const u = shaders.uniforms
  u.uOpen.value = 1.29
  u.uFlight.value = 1
  u.uGain.value = 1.19
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4; i++) {
    u.uTime.value = (i * .5 - .55) / 1445.13
    group.rotation.set([-.15,.27,.12,-.51][row],[-1.36,-.796,-1.03,-.412][row],0,'YXZ')
    renderer.setViewport(i * tile, (3 - row) * tile,tile,tile)
    for (const sub of [0,-.47,.49]) {
      group.children[0].visible = !sub
      u.uExposure.value = sub
      renderer.render(scene,camera)
    }
  }
  const airborne = renderer.domElement.toDataURL('image/png')
  renderer.dispose()
  return { atlas, detail, faces, airborne }
}
