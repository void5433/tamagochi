/**
 * main.js — точка входа приложения.
 *
 * Собирает всё вместе: восстанавливает сохранение (или показывает экран выбора),
 * создаёт сцену и питомца, связывает кнопки/клик с действиями, ведёт тик
 * (раз в 1 сек), автосохранение (раз в 5 сек) и пузырь-реплику (проекция через
 * camera.project). Модели грузятся из assets/models/; при их отсутствии
 * pet.js ставит заглушку-куб, а здесь показывается понятное сообщение.
 */

import { createUI } from './ui.js'
import { createScene } from './scene.js'
import { loadPet } from './pet.js'
import { createInitialState, levelScale } from './state.js'
import * as storage from './storage.js'
import {
  TICK_MS,
  SAVE_MS,
  CLICK_COOLDOWN_MS,
  applyAction,
  applyClick,
  tick,
  createCooldowns,
  cooldownKey,
  greeting,
  PHRASES,
} from './actions.js'

const MODEL_ROOT = 'assets/models/'

const app = document.getElementById('app')
if (!app) throw new Error('Не найден контейнер #app')

if (!globalThis.THREE) {
  app.textContent = 'Не удалось загрузить Three.js — проверьте папку vendor/.'
  throw new Error('Three.js не загружен (vendor/three.min.js)')
}

const ui = createUI(app)
const cooldowns = createCooldowns(() => Date.now(), { click: CLICK_COOLDOWN_MS })

let state = null
let hud = null
let scene = null
let pet = null
let stopLoop = null
let tickTimer = null
let saveTimer = null
let tickCount = 0

// Старт: продолжаем сохранение (с офлайн-догоном) или предлагаем выбор.
const saved = storage.load({ catchUp: true })
if (saved) {
  startGame(saved)
} else {
  ui.showSelection({
    onConfirm({ species, name, owner }) {
      startGame(createInitialState(species, name, owner))
    },
  })
}

function startGame(initialState) {
  state = { ...initialState, sleeping: false }

  hud = ui.showGame({ onAction: handleAction, cooldowns })

  scene = createScene(hud.stage, { onPetClick: handleClick })

  pet = loadPet({
    species: state.pet.species,
    modelRoot: MODEL_ROOT,
    scene: scene.scene,
    animation: 'idle',
    onReady(handle) {
      state = { ...state, pet: { ...state.pet, scale: handle.scale } }
      handle.setGrowth(levelScale(state.pet.level))
      scene.setSelectable(handle.root)
      refreshHud()
    },
    onError() {
      hud.toast('Модель не найдена — показана заглушка')
    },
  })
  scene.setSelectable(pet ? pet.root : null)

  // Приветствие по имени владельца.
  hud.say(greeting(state.meta && state.meta.owner))

  // Цикл рендера: анимация миксера + позиция пузыря.
  stopLoop = scene.start((dt) => {
    if (pet) pet.update(dt)
    updateBubble()
  })

  tickTimer = setInterval(() => {
    state = tick(state, 1)
    tickCount += 1
    maybePhrase()
    refreshHud()
  }, TICK_MS)

  saveTimer = setInterval(persist, SAVE_MS)

  refreshHud()
}

/** Кнопка действия: кулдаун → эффект → возможный ап-левел → обновление HUD. */
function handleAction(actionId) {
  const bucket = cooldownKey(actionId)
  if (!cooldowns.can(bucket)) return
  cooldowns.trigger(bucket)

  const result = applyAction(state, actionId, pet)
  state = result.state

  if (result.played) hud.say(PHRASES.thanks)
  if (result.leveledUp) {
    hud.toast('Питомец вырос!')
    if (pet) pet.setGrowth(levelScale(state.pet.level))
  }
  refreshHud()
}

/** Клик по питомцу (Raycaster): прыжок + настроение, кулдаун 3 с. */
function handleClick() {
  if (!cooldowns.can('click')) return
  cooldowns.trigger('click')
  state = applyClick(state, pet)
  hud.say(PHRASES.idle) // довольное «Мурр~»
  refreshHud()
}

/** Позиция HTML-пузыря над головой через camera.project. */
function updateBubble() {
  if (!hud || !pet || !pet.ready) return
  const headY = (pet.headHeight || 1.6) * (pet.growth || 1)
  hud.setBubblePosition(scene.project({ x: 0, y: headY, z: 0 }))
}

/** Редкие реплики по состоянию (голод / скука / просто так). */
function maybePhrase() {
  if (tickCount % 10 !== 0) return
  if (Math.random() > 0.35) return
  const s = state.stats || {}
  if (s.hunger < 30) hud.say(PHRASES.hungry)
  else if (s.happiness < 30) hud.say(PHRASES.wantPlay)
  else hud.say(PHRASES.idle)
}

function refreshHud() {
  if (!hud) return
  hud.update({
    name: state.pet.name,
    species: state.pet.species,
    level: state.pet.level,
    xp: state.pet.xp,
    coins: state.meta.coins,
    stats: state.stats,
    sleeping: state.sleeping,
  })
}

/** Сохраняет состояние, отбрасывая runtime-поле `sleeping`. */
function persist() {
  if (!state) return
  const { sleeping, ...persisted } = state
  storage.save(persisted)
}

// Последнее сохранение при закрытии страницы.
globalThis.addEventListener('beforeunload', persist)

export function dispose() {
  if (stopLoop) stopLoop()
  if (tickTimer) clearInterval(tickTimer)
  if (saveTimer) clearInterval(saveTimer)
  persist()
  if (pet) pet.dispose()
  if (scene) scene.dispose()
}