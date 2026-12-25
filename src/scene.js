import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const clamp = (n, low, high) => Math.max(low, Math.min(high, n))

/** Build the canvas-backed pet world and its small interaction API. */
export function createScene(canvas, { onTap, onFrame } = {}) {
  if (!(canvas instanceof HTMLCanvasElement)) throw new TypeError('createScene expects a canvas element')

  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#d9eef4')
  scene.fog = new THREE.Fog('#d9eef4', 13, 30)
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80)
  camera.position.set(2.7, 2.8, 4.8)
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08

  scene.add(new THREE.HemisphereLight(0xfff5df, 0x839b88, 2.0))
  const sun = new THREE.DirectionalLight(0xfff0d6, 2.4)
  sun.position.set(-3, 7, 5)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.left = sun.shadow.camera.bottom = -8
  sun.shadow.camera.right = sun.shadow.camera.top = 8
  sun.shadow.bias = -0.0003
  scene.add(sun)

  const groundMat = new THREE.MeshStandardMaterial({ color: '#91b88a', roughness: 0.95 })
  const ground = new THREE.Mesh(new THREE.CircleGeometry(12, 64), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.025
  ground.receiveShadow = true
  scene.add(ground)
  const island = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.6, 0.18, 64), new THREE.MeshStandardMaterial({ color: '#70966a', roughness: 1 }))
  island.position.y = -0.11
  island.receiveShadow = true
  scene.add(island)

  const controls = new OrbitControls(camera, canvas)
  controls.target.set(0, 0.92, 0)
  controls.enableDamping = true
  controls.dampingFactor = 0.075
  controls.enablePan = false
  controls.minDistance = 3.2
  controls.maxDistance = 10
  controls.minPolarAngle = 0.32
  controls.maxPolarAngle = Math.PI * 0.49
  controls.update()
  canvas.style.touchAction = 'none'

  let width = 1, height = 1, disposed = false, raf = 0
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  const pointerWorld = new THREE.Vector3()
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.9)
  let pointerX = 0
  let down = null
  let mood = 0
  let startAt = 0
  const tempColor = new THREE.Color()

  function resize() {
    const rect = canvas.getBoundingClientRect()
    const w = Math.max(1, rect.width || canvas.clientWidth || 1)
    const h = Math.max(1, rect.height || canvas.clientHeight || 1)
    width = w; height = h
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
  observer?.observe(canvas)
  resize()

  function locate(e) {
    const rect = canvas.getBoundingClientRect()
    pointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1
    pointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    pointerX = pointer.x
    raycaster.setFromCamera(pointer, camera)
    raycaster.ray.intersectPlane(plane, pointerWorld)
  }
  function pointerDown(e) {
    if (e.button !== undefined && e.button !== 0) return
    down = { x: e.clientX, y: e.clientY, id: e.pointerId }
  }
  function pointerUp(e) {
    if (!down || (e.pointerId !== undefined && e.pointerId !== down.id)) return
    const distance = Math.hypot(e.clientX - down.x, e.clientY - down.y)
    down = null
    if (distance > 9) return
    locate(e)
    onTap?.(raycaster)
  }
  function pointerMove(e) { locate(e) }
  canvas.addEventListener('pointerdown', pointerDown)
  canvas.addEventListener('pointerup', pointerUp)
  canvas.addEventListener('pointermove', pointerMove)
  const pointerCancel = () => { down = null }
  canvas.addEventListener('pointercancel', pointerCancel)

  function project(object, out = {}) {
    const p = object?.isVector3 ? object : object?.isObject3D
      ? object.getWorldPosition(pointerWorld)
      : pointerWorld.set(Number(object?.x) || 0, Number(object?.y) || 0, Number(object?.z) || 0)
    const projected = p.clone().project(camera)
    const rect = canvas.getBoundingClientRect()
    const inFrustum = Math.abs(projected.x) <= 1 && Math.abs(projected.y) <= 1 && Math.abs(projected.z) <= 1
    const forward = p.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) > 0
    out.x = (projected.x * 0.5 + 0.5) * (rect.width || width)
    out.y = (-projected.y * 0.5 + 0.5) * (rect.height || height)
    out.visible = inFrustum && forward
    return out
  }
  function setMood(value) { mood = clamp(Number(value) || 0, 0, 1) }
  function frame(now) {
    if (disposed) return
    raf = requestAnimationFrame(frame)
    const t = now / 1000
    const dt = startAt ? Math.min(0.05, Math.max(0, (now - startAt) / 1000)) : 0
    startAt = now
    controls.update()
    camera.updateMatrixWorld()
    sun.color.copy(tempColor.set('#fff0d6').lerp(new THREE.Color('#d6e4ff'), (1 - Math.cos(t * 0.025)) * 0.5))
    sun.intensity = 1.65 + (Math.sin(t * 0.025) + 1) * 0.42
    scene.background.setHSL(0.55, 0.32, 0.88 - (1 - Math.cos(t * 0.025)) * 0.045 - mood * 0.025)
    scene.fog.color.copy(scene.background)
    onFrame?.(dt, t)
    renderer.render(scene, camera)
  }
  raf = requestAnimationFrame(frame)

  function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(raf)
    observer?.disconnect()
    canvas.removeEventListener('pointerdown', pointerDown)
    canvas.removeEventListener('pointerup', pointerUp)
    canvas.removeEventListener('pointermove', pointerMove)
    canvas.removeEventListener('pointercancel', pointerCancel)
    controls.dispose()
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose()
      if (o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) m.dispose()
    })
    renderer.dispose()
  }
  return { scene, camera, renderer, project, setMood, dispose, get pointerX() { return pointerX } }
}
