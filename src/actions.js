/**
 * actions.js — игровые действия, маппинг анимаций, кулдауны и живой тик.
 *
 * Действия меняют шкалы, дают опыт/монеты и запускают анимацию через handle
 * питомца (pet.js). Тик продвигает шкалы на один шаг (по умолчанию 1 секунда).
 * Монеты/опыт начисляются за 4 основных действия; пробуждение — бесплатно.
 */

import { STAT_KEYS, DECAY_RATES, clamp, applyXp } from './state.js'

/** Интервал живого тика (1 сек). */
export const TICK_MS = 1000
/** Интервал автосохранения (5 сек). */
export const SAVE_MS = 5000
/** Кулдаун на кнопку действия (1.5 сек). */
export const COOLDOWN_MS = 1500
/** Кулдаун на «поглаживание» кликом по питомцу (3 сек). */
export const CLICK_COOLDOWN_MS = 3000
/** Длительность кроссфейда анимаций (0.25 сек). */
export const CROSSFADE_S = 0.25

/** Награды за основное действие. */
export const COINS_PER_ACTION = 1
export const XP_PER_ACTION = 5

/**
 * Восстановление во сне (единиц в секунду).
 * `happiness` растёт — так «уходит скука» (−скука = рост настроения).
 */
export const SLEEP_RATES = Object.freeze({
  energy: 4,
  happiness: 1.5,
})

/**
 * Справочник действий.
 *
 *   anim     — { clip, fallback }: клип и запасной клип, если основного нет.
 *   effects  — дельты шкал.
 *
 * `sleep` / `wake` — один переключатель «Спать/Проснуться»; мгновенных цифр
 * эффектов не дают, восстановление энергии и настроения происходит в `tick`,
 * пока питомец спит.
 */
export const ACTIONS = Object.freeze({
  feed: {
    anim: { clip: 'eat', fallback: 'idle' },
    effects: { hunger: 25 },
  },
  play: {
    anim: { clip: 'run', fallback: 'jump' },
    effects: { happiness: 20, energy: -10, hunger: -8 },
  },
  sleep: {
    anim: { clip: 'sleep', fallback: 'idle' },
    effects: {},
  },
  wake: {
    anim: { clip: 'idle', fallback: 'idle' },
    effects: {},
  },
  wash: {
    anim: { clip: 'sit', fallback: 'idle' },
    effects: { cleanliness: 30 },
  },
})

/** Порядок кнопок в HUD. */
export const ACTION_IDS = Object.freeze(['feed', 'play', 'sleep', 'wash'])

/** Реплики питомца. */
export const PHRASES = Object.freeze({
  idle: 'Мурр~',
  hungry: 'Хочу есть',
  wantPlay: 'Давай играть',
  thanks: 'Спасибо!',
})

/** Приветствие по имени владельца. */
export function greeting(owner) {
  const name = (owner && String(owner).trim()) || 'хозяин'
  return `Привет, ${name}!`
}

/**
 * Кулдаун-«корзина» действия. Кнопка «Спать/Проснуться» одна, поэтому
 * `sleep` и `wake` делят один слот кулдауна.
 */
export function cooldownKey(actionId) {
  return actionId === 'wake' ? 'sleep' : actionId
}

/**
 * Подбирает клип по правилу: основной → запасной → `idle` → первый доступный.
 * @param {object|null} pet handle из pet.js (или null, если модели нет).
 * @param {{clip:string, fallback?:string}} anim
 * @returns {string|null} Имя доступного клипа или null.
 */
export function resolveClip(pet, anim) {
  const has = (name) => !!pet && !!pet.clipsByName && !!pet.clipsByName[name]
  if (has(anim.clip)) return anim.clip
  if (anim.fallback && has(anim.fallback)) return anim.fallback
  if (has('idle')) return 'idle'
  if (pet && Array.isArray(pet.clips) && pet.clips.length) return pet.clips[0]
  return null
}

/**
 * Применяет действие: меняет шкалы (в [0,100]), проигрывает анимацию с
 * кроссфейдом, начисляет +1 монету и +XP (для 4 основных действий), и
 * переключает сон для `sleep`/`wake`.
 *
 * @param {object} state Текущее состояние (может содержать runtime-поле `sleeping`).
 * @param {string} actionId Ключ из ACTIONS.
 * @param {object|null} pet handle питомца.
 * @returns {{state:object, played:boolean, clip:string|null, leveledUp:boolean}}
 */
export function applyAction(state, actionId, pet) {
  const def = ACTIONS[actionId]
  if (!def) return { state, played: false, clip: null, leveledUp: false }

  const clip = resolveClip(pet, def.anim)
  if (pet && clip) pet.play(clip, CROSSFADE_S)

  const stats = { ...(state.stats || {}) }
  for (const key of STAT_KEYS) {
    const delta = def.effects[key] || 0
    if (delta) stats[key] = clamp((stats[key] || 0) + delta)
  }

  let sleeping = !!state.sleeping
  if (actionId === 'sleep') sleeping = true
  else if (actionId === 'wake') sleeping = false

  let next = { ...state, stats, sleeping }
  let leveledUp = false

  // Ресурсные награды только за 4 основных действия (пробуждение — бесплатно).
  if (actionId !== 'wake') {
    const coins = Math.max(0, Number(next.meta?.coins) || 0) + COINS_PER_ACTION
    const withCoins = { ...next, meta: { ...(next.meta || {}), coins } }
    const result = applyXp(withCoins, XP_PER_ACTION)
    next = result.state
    leveledUp = result.leveledUp
  }

  return { state: next, played: true, clip, leveledUp }
}

/**
 * Клик по питомцу (Raycaster): прыжок + настроение +2.
 * Монеты и опыт не начисляются — это бесплатное «поглаживание».
 *
 * @param {object} state Текущее состояние.
 * @param {object|null} pet handle питомца.
 * @returns {object} Новое состояние.
 */
export function applyClick(state, pet) {
  const clip = resolveClip(pet, { clip: 'jump', fallback: 'idle' })
  if (pet && clip) pet.play(clip, CROSSFADE_S)

  const stats = { ...(state.stats || {}) }
  stats.happiness = clamp((stats.happiness || 0) + 2)
  return { ...state, stats }
}

/**
 * Живой тик: продвигает шкалы на `dtSeconds` (по умолчанию 1 сек).
 *
 * Бодрствование — все четыре шкалы убывают по DECAY_RATES. Сон — энергия и
 * настроение растут по SLEEP_RATES, а сытость и чистота продолжают убывать.
 * Скорости совпадают с офлайн-догоном `applyDecay` (state.js).
 *
 * @param {object} state Текущее состояние.
 * @param {number} [dtSeconds=1] Прошедшее время в секундах.
 * @returns {object} Новое состояние с обновлёнными шкалами и lastUpdate.
 */
export function tick(state, dtSeconds = 1) {
  const stats = { ...(state.stats || {}) }
  const sleeping = !!state.sleeping

  for (const key of STAT_KEYS) {
    const cur = stats[key] ?? 0
    if (sleeping && key === 'energy') {
      stats[key] = clamp(cur + SLEEP_RATES.energy * dtSeconds)
    } else if (sleeping && key === 'happiness') {
      stats[key] = clamp(cur + SLEEP_RATES.happiness * dtSeconds)
    } else {
      stats[key] = clamp(cur - DECAY_RATES[key] * dtSeconds)
    }
  }

  return { ...state, stats, lastUpdate: Date.now() }
}

/**
 * Фабрика кулдаунов: по «корзине» запоминает время последнего срабатывания.
 * @param {()=>number} [now] Часы (по умолчанию Date.now).
 * @param {Record<string,number>} [durations] Свои длительности по ключам
 *   (например `{ click: CLICK_COOLDOWN_MS }`); по умолчанию COOLDOWN_MS.
 * @returns {{remaining:(key:string)=>number, can:(key:string)=>boolean, trigger:(key:string)=>void}}
 */
export function createCooldowns(now = () => Date.now(), durations = {}) {
  const last = new Map()
  return {
    remaining(key) {
      const limit = Number(durations[key]) > 0 ? Number(durations[key]) : COOLDOWN_MS
      const since = now() - (last.get(key) || 0)
      return Math.max(0, limit - since)
    },
    can(key) {
      return this.remaining(key) <= 0
    },
    trigger(key) {
      last.set(key, now())
    },
  }
}