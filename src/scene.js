/**
 * scene.js — Three.js сцена «уютная поляна».
 *
 * Создаёт WebGLRenderer, камеру под углом 3/4, мягкий свет (ambient/hemisphere
 * + directional с тенями), процедурный пол-поляну и OrbitControls с
 * ограничениями: камера не уходит под пол, зум колесом, лимит дистанции.
 *
 * Модуль не использует сборщик: THREE и OrbitControls берутся из
 * `globalThis.THREE` (подключаются как глобальные скрипты перед ним).
 */

// Пределы орбиты камеры (в радианах и единицах расстояния).
const MIN_POLAR = 0.25            // не даёт смотреть строго сверху
const MAX_POLAR = Math.PI / 2 - 0.04 // не даёт уйти под плоскость пола
const MIN_DISTANCE = 2.2
const MAX_DISTANCE = 12

/**
 * Создаёт и монтирует сцену в переданный DOM-контейнер.
 *
 * @param {HTMLElement} container Элемент, в который вставится <canvas>.
 * @param {object} [options]
 * @param {number} [options.width]   Резервная ширина, если контейнер ещё не измерен.
 * @param {number} [options.height]  Резервная высота.
 * @param {string|number} [options.sky] Цвет неба (для background/fog).
 * @returns {object} API сцены:
 *   { renderer, scene, camera, controls, floor, decor,
 *     render(), start(onFrame), resize(), dispose() }
 */
export function createScene(container, options = {}) {
  const THREE = globalThis.THREE
  if (!THREE || !THREE.WebGLRenderer) {
    throw new Error('scene.js: THREE не загружен — подключи vendor/three.min.js первым')
  }
  if (!THREE.OrbitControls) {
    throw new Error('scene.js: OrbitControls не загружен — подключи vendor/OrbitControls.js')
  }

  const width = container.clientWidth || options.width || 800
  const height = container.clientHeight || options.height || 600

  // ------- Renderer -------
  const renderer = new THREE.WebGLRenderer({ antialias: true })
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, 2))
  renderer.setSize(width, height)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding
  if (THREE.ACESFilmicToneMapping !== undefined) {
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
  }
  container.appendChild(renderer.domElement)

  // ------- Сцена и фон -------
  const scene = new THREE.Scene()
  const sky = options.sky ?? 0xcfe8f7
  scene.background = new THREE.Color(sky)
  scene.fog = new THREE.Fog(scene.background.getHex(), 16, 46)

  // ------- Камера 3/4 -------
  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 120)
  camera.position.set(4.4, 3.5, 6.6)

  // ------- Свет: ambient + hemisphere + directional (тени) -------
  const ambient = new THREE.AmbientLight(0xffffff, 0.35)
  scene.add(ambient)

  const hemi = new THREE.HemisphereLight(0xffffff, 0x8ba06b, 0.5)
  scene.add(hemi)

  const sun = new THREE.DirectionalLight(0xfff3dd, 1.4)
  sun.position.set(6, 11, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.camera.near = 0.5
  sun.shadow.camera.far = 45
  const ext = 13
  sun.shadow.camera.left = -ext
  sun.shadow.camera.right = ext
  sun.shadow.camera.top = ext
  sun.shadow.camera.bottom = -ext
  sun.shadow.bias = -0.00025
  sun.shadow.normalBias = 0.02
  scene.add(sun)
  scene.add(sun.target)

  // ------- Процедурная поляна -------
  const floor = createMeadow(THREE)
  scene.add(floor)

  // ------- Декор для уюта -------
  const decor = createDecor(THREE)
  scene.add(decor)

  // ------- OrbitControls с ограничениями -------
  const controls = new THREE.OrbitControls(camera, renderer.domElement)
  controls.target.set(0, 0.7, 0)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false       // не блуждаем по поляне
  controls.enableZoom = true       // зум колесом
  controls.zoomSpeed = 0.9
  controls.minDistance = MIN_DISTANCE
  controls.maxDistance = MAX_DISTANCE
  controls.minPolarAngle = MIN_POLAR
  controls.maxPolarAngle = MAX_POLAR
  controls.update()

  // ------- Raycaster: клик по питомцу -------
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let selectables = []

  function pick(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect()
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(pointer, camera)

    const targets = []
    for (const s of selectables) {
      s.traverse((o) => { if (o.isMesh) targets.push(o) })
    }
    return { hits: raycaster.intersectObjects(targets, false), pointer: pointer.clone() }
  }

  function onPointerDown(ev) {
    const clientX = ev.clientX !== undefined ? ev.clientX : ev.touches?.[0]?.clientX
    const clientY = ev.clientY !== undefined ? ev.clientY : ev.touches?.[0]?.clientY
    if (clientX === undefined || clientY === undefined) return
    const { hits } = pick(clientX, clientY)
    if (hits.length > 0 && typeof options.onPetClick === 'function') {
      options.onPetClick(hits[0], hits[0].point)
    }
  }
  renderer.domElement.addEventListener('pointerdown', onPointerDown)

  /** Задаёт объект (корень питомца), по которому ловим клики. */
  function setSelectable(object) {
    selectables = object ? [object] : []
  }

  // ------- Проекция точки мира в экранные координаты (для HTML-пузыря) -------
  const _proj = new THREE.Vector3()
  function project(world) {
    _proj.set(world.x, world.y, world.z).project(camera)
    const w = renderer.domElement.clientWidth || width
    const h = renderer.domElement.clientHeight || height
    return {
      x: (_proj.x * 0.5 + 0.5) * w,
      y: (-_proj.y * 0.5 + 0.5) * h,
      z: _proj.z,
      visible: _proj.z > -1 && _proj.z < 1,
    }
  }

  // ------- Подстройка под размер контейнера -------
  function resize() {
    const w = container.clientWidth || width
    const h = container.clientHeight || height
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }

  let observer = null
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(resize)
    observer.observe(container)
  } else if (typeof globalThis.addEventListener === 'function') {
    globalThis.addEventListener('resize', resize)
  }

  /** Один кадр: обновляет контролы и рисует сцену. */
  function render() {
    controls.update()
    renderer.render(scene, camera)
  }

  /**
   * Запускает цикл requestAnimationFrame.
   * @param {(dt:number, now:number)=>void} [onFrame] Вызывается каждый кадр с
   *   delta-временем (сёк, зажато до 0.05) и таймстампом.
   * @returns {()=>void} Функция остановки цикла.
   */
  function start(onFrame) {
    let last = performance.now()
    let raf = 0
    const tick = () => {
      const now = performance.now()
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (onFrame) onFrame(dt, now)
      render()
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }

  /** Полностью уничтожает сцену: контролы, рендерер, canvas и слушатели. */
  function dispose() {
    renderer.domElement.removeEventListener('pointerdown', onPointerDown)
    if (observer) observer.disconnect()
    else if (typeof globalThis.removeEventListener === 'function') globalThis.removeEventListener('resize', resize)
    controls.dispose()
    renderer.dispose()
    if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement)
  }

  return { renderer, scene, camera, controls, floor, decor, render, start, resize, dispose, project, setSelectable }
}

/** Процедурный пол-поляна: canvas-текстура травы на круглой плоскости. */
function createMeadow(THREE) {
  const texture = drawGrassTexture(THREE)
  const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 1, metalness: 0 })
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 72), material)
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  return floor
}

/** Рисует бесшовную траву: градиент + шум-травинки + точки-цветы. */
function drawGrassTexture(THREE) {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')

  const base = ctx.createLinearGradient(0, 0, size, size)
  base.addColorStop(0, '#7cab5a')
  base.addColorStop(0.5, '#6f9c4d')
  base.addColorStop(1, '#5d8840')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, size, size)

  // Шум: мелкие травинки двух оттенков.
  for (let i = 0; i < 14000; i += 1) {
    const x = Math.random() * size
    const y = Math.random() * size
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(90,140,60,0.22)' : 'rgba(150,190,90,0.20)'
    ctx.fillRect(x, y, 1.5, 3.5)
  }

  // Маленькие цветы.
  for (let i = 0; i < 220; i += 1) {
    const x = Math.random() * size
    const y = Math.random() * size
    ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.85)' : 'rgba(255,225,120,0.85)'
    ctx.beginPath()
    ctx.arc(x, y, 2 + Math.random() * 2.5, 0, Math.PI * 2)
    ctx.fill()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(5, 5)
  if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding
  texture.anisotropy = 4
  return texture
}

/** Низкополигональный декор: кустики, пучки травы и пара цветков. */
function createDecor(THREE) {
  const group = new THREE.Group()
  const rand = (a, b) => a + Math.random() * (b - a)
  const greens = [0x5d8840, 0x6f9c4d, 0x4c7734, 0x7cab5a]

  // Кусты (сплюснутые икосаэдры).
  const bushGeo = new THREE.IcosahedronGeometry(0.5, 0)
  for (let i = 0; i < 5; i += 1) {
    const angle = (i / 5) * Math.PI * 2 + rand(-0.4, 0.4)
    const radius = rand(2.6, 5.5)
    const mat = new THREE.MeshStandardMaterial({ color: greens[(Math.random() * greens.length) | 0], roughness: 1, flatShading: true })
    const bush = new THREE.Mesh(bushGeo, mat)
    bush.position.set(Math.cos(angle) * radius, 0.35, Math.sin(angle) * radius)
    const s = rand(0.5, 1.15)
    bush.scale.set(s, s * rand(0.55, 0.9), s)
    bush.castShadow = true
    bush.receiveShadow = true
    group.add(bush)
  }

  // Пучки травы (тонкие конусы).
  const bladeGeo = new THREE.ConeGeometry(0.06, 1, 5)
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x4c7734, roughness: 1 })
  for (let i = 0; i < 24; i += 1) {
    const angle = Math.random() * Math.PI * 2
    const radius = rand(0.8, 4.6)
    const blade = new THREE.Mesh(bladeGeo, bladeMat)
    blade.position.set(Math.cos(angle) * radius, 0.2, Math.sin(angle) * radius)
    blade.scale.set(1, rand(0.45, 1.2), 1)
    group.add(blade)
  }

  // Цветы: стебель + шарик.
  const stemGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6)
  const headGeo = new THREE.SphereGeometry(0.07, 8, 8)
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x5d8840, roughness: 1 })
  const headMats = [0xffffff, 0xffe070, 0xffb6c1]
  for (let i = 0; i < 8; i += 1) {
    const angle = Math.random() * Math.PI * 2
    const radius = rand(1.2, 5)
    const flower = new THREE.Group()
    const stem = new THREE.Mesh(stemGeo, stemMat)
    stem.position.y = 0.22
    const head = new THREE.Mesh(headGeo, new THREE.MeshStandardMaterial({ color: headMats[i % headMats.length], roughness: 0.7 }))
    head.position.y = 0.48
    flower.add(stem, head)
    flower.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
    group.add(flower)
  }

  return group
}