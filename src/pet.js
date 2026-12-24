/**
 * pet.js — загрузка модели питомца через GLTFLoader.
 *
 * - Грузит GLB, нормализует масштаб по bounding box (Box3().setFromObject),
 *   чтобы кот и лиса были сопоставимого размера, и ставит модель на пол (y=0).
 * - Создаёт AnimationMixer и играет клип (по умолчанию `idle`) с кроссфейдом.
 * - Печатает в консоль список имён клипов: `gltf.animations.map(a => a.name)`.
 * - Если файл не загрузился — ставит заглушку-куб и пишет ошибку в консоль.
 *
 * THREE и GLTFLoader берутся из `globalThis.THREE` (без сборщика).
 */

/** Файлы моделей по видам. */
export const MODELS = Object.freeze({
  cat: 'animal_cat.glb',
  fox: 'animal_fox.glb',
})

const TARGET_HEIGHT = 1.6 // целевая высота питомца в мировых единицах
const CROSSFADE = 0.35    // длительность кроссфейда между клипами, секунды

/**
 * Загружает питомца и возвращает «ручку» (handle) для управления.
 *
 * @param {object} [options]
 * @param {'cat'|'fox'} [options.species='cat'] Вид питомца (по умолчанию кот).
 * @param {string} [options.modelRoot='assets/models/'] Префикс URL моделей.
 * @param {string} [options.animation='idle'] Клип, играющий сразу после загрузки.
 * @param {THREE.Scene|null} [options.scene=null] Сцена, в которую сразу добавится корень питомца.
 * @param {number} [options.targetHeight=1.6] Целевая высота после нормализации.
 * @param {(handle:object)=>void} [options.onReady] Вызывается после успешной загрузки.
 * @param {(err:unknown, handle:object)=>void} [options.onError] Вызывается при ошибке.
 * @returns {object} handle: { species, url, root, model, mixer, clips, scale,
 *   ready, failed, current, play(name), update(dt), dispose() }
 */
export function loadPet(options = {}) {
  const THREE = globalThis.THREE
  if (!THREE || !THREE.GLTFLoader) {
    console.error('[pet] THREE/GLTFLoader не загружены — модель не может быть создана')
    return null
  }

  const {
    species = 'cat',
    modelRoot = 'assets/models/',
    animation = 'idle',
    scene = null,
    targetHeight = TARGET_HEIGHT,
    onReady = null,
    onError = null,
  } = options

  const file = MODELS[species] || MODELS.cat
  const url = `${modelRoot}${file}`

  const root = new THREE.Group()
  root.name = `pet-${species}`
  if (scene) scene.add(root)

  const handle = {
    species,
    url,
    root,
    model: null,
    mixer: null,
    clips: [],       // имена клипов
    clipsByName: {}, // имя -> AnimationClip
    scale: 1,        // применённый масштаб нормализации (базовый, по виду)
    growth: 1,       // множитель роста от уровня (levelScale)
    headHeight: TARGET_HEIGHT, // высота головы (для якоря HTML-пузыря)
    ready: false,
    failed: false,
    current: null,       // имя текущего клипа
    currentAction: null, // текущая AnimationAction
    _sep: null,          // данные «покачивания» заглушки
    play: null,
    update: null,
    setGrowth: null,
    dispose: null,
  }

  handle.update = (dt) => {
    if (handle.mixer) handle.mixer.update(dt)
    if (handle._sep) {
      // Лёгкое покачивание заглушки-куба, чтобы сцена не выглядела мёртвой.
      handle._sep.t += dt
      handle.model.position.y = handle._sep.baseY + Math.sin(handle._sep.t * 2) * 0.03
      handle.model.rotation.y += dt * 0.4
    }
  }

  /**
   * Проигрывает клип через AnimationMixer с кроссфейдом.
   * @param {string} name Имя клипа (например 'idle', 'eat', 'sleep').
   * @param {number} [duration=CROSSFADE] Длительность кроссфейда, сек.
   * @returns {boolean} true, если клип найден и запущен.
   */
  handle.play = (name, duration = CROSSFADE) => {
    if (!handle.mixer || !handle.clipsByName[name]) return false
    if (name === handle.current && handle.currentAction && handle.currentAction.isRunning()) return false

    const next = handle.mixer.clipAction(handle.clipsByName[name])
    const prev = handle.currentAction

    if (prev && prev !== next) {
      next.reset().play()
      next.crossFadeFrom(prev, duration, true)
    } else {
      next.reset().play()
    }

    handle.currentAction = next
    handle.current = name
    return true
  }

  handle.dispose = () => {
    if (handle.mixer) handle.mixer.stopAllAction()
    if (handle.model) disposeObject(handle.model)
    if (handle.root.parent) handle.root.parent.remove(handle.root)
    handle.mixer = null
    handle.model = null
  }

  /**
   * Применяет «рост» уровня: масштабирует внешний контейнер `root` (который
   * стоит в начале координат), поэтому модель растёт вокруг точки на полу и
   * «ноги» остаются на y = 0 при любом множителе.
   * @param {number} factor Множитель роста (1 — нет роста, до 1.5).
   */
  handle.setGrowth = (factor) => {
    const f = Number(factor)
    if (!Number.isFinite(f) || f <= 0) return
    handle.growth = f
    handle.root.scale.setScalar(f)
  }

  const loader = new THREE.GLTFLoader()
  loader.load(
    url,
    (gltf) => finishLoad(THREE, gltf, handle, { targetHeight, animation, onReady }),
    undefined,
    (err) => finishError(THREE, handle, { onError }, err),
  )

  return handle
}

/** Успешная загрузка: нормализация, тени, mixer, стартовый клип. */
function finishLoad(THREE, gltf, handle, opts) {
  const model = gltf.scene

  // Требование: вывести имена всех клипов в консоль.
  const clipNames = (gltf.animations || []).map((a) => a.name)
  console.log(`[pet] клипы (${handle.species}):`, clipNames)

  // Нормализация масштаба по bounding box + постановка на пол (min.y = 0).
  const { scale, topY } = normalizeAndPlace(THREE, model, opts.targetHeight)
  handle.scale = scale
  handle.headHeight = topY

  model.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true
      obj.receiveShadow = true
    }
  })

  handle.root.add(model)
  handle.model = model

  if (clipNames.length > 0) {
    handle.mixer = new THREE.AnimationMixer(model)
    for (const clip of gltf.animations) {
      handle.clips.push(clip.name)
      handle.clipsByName[clip.name] = clip
    }

    const startClip = handle.clipsByName[opts.animation] || gltf.animations[0]
    const action = handle.mixer.clipAction(startClip)
    action.reset().play()
    handle.currentAction = action
    handle.current = startClip.name
  }

  handle.ready = true
  if (opts.onReady) opts.onReady(handle)
}

/** Ошибка загрузки: заглушка-куб + сообщение в консоль. */
function finishError(THREE, handle, opts, err) {
  console.error(`[pet] не удалось загрузить модель «${handle.url}»:`, (err && (err.message || err)) || err)
  console.warn('[pet] устанавливаю заглушку-куб вместо модели')

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.65, 0.65),
    new THREE.MeshStandardMaterial({ color: 0xe07a5f, roughness: 0.8, metalness: 0 }),
  )
  box.position.y = 0.325
  box.castShadow = true
  box.receiveShadow = true

  handle.root.add(box)
  handle.model = box
  handle.failed = true
  handle.headHeight = 0.65
  handle._sep = { t: 0, baseY: box.position.y }
  handle.ready = true

  if (opts.onError) opts.onError(err, handle)
}

/** Масштабирует модель до целевой высоты и ставит её «ногами» на y = 0. */
function normalizeAndPlace(THREE, model, targetHeight) {
  const box = new THREE.Box3().setFromObject(model)
  const size = box.getSize(new THREE.Vector3())

  let scale = 1
  if (size.y > 0) {
    scale = targetHeight / size.y
    model.scale.setScalar(scale)
    model.updateMatrixWorld(true)
  }

  const placed = new THREE.Box3().setFromObject(model)
  model.position.y -= placed.min.y // нижняя точка → 0 (пол)

  const height = placed.max.y - placed.min.y
  return { scale, topY: height }
}

/** Рекурсивно освобождает геометрию, материалы и текстуры объекта. */
function disposeObject(rootObject) {
  rootObject.traverse((obj) => {
    if (obj.isMesh) {
      if (obj.geometry) obj.geometry.dispose()
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material]
      for (const mat of materials) {
        if (!mat) continue
        if (mat.map) mat.map.dispose()
        mat.dispose()
      }
    }
  })
}