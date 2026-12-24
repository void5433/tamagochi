/**
 * state.js — чистая модель состояния тамагочи.
 *
 * Никаких побочных эффектов: только константы, фабрика начального состояния,
 * офлайн-догон `applyDecay` и опыт/уровни. Все функции иммутабельны — возвращают
 * новый объект и не трогают переданный.
 */

/** Ключи четырёх шкал, в фиксированном порядке. */
export const STAT_KEYS = Object.freeze(['hunger', 'happiness', 'energy', 'cleanliness'])

/**
 * Предел офлайн-догона: 7 суток в секундах (604800).
 * Прошедшие сверх этого часы не учитываются.
 */
export const MAX_CATCHUP_SECONDS = 7 * 24 * 60 * 60

/**
 * Скорость убывания каждой шкалы в «единицах в секунду» (при 100 = полная).
 *
 *   hunger      — 100 → 0 за ~6 часов
 *   happiness   — 100 → 0 за ~8 часов
 *   energy      — 100 → 0 за ~9 часов
 *   cleanliness — 100 → 0 за ~12 часов
 */
export const DECAY_RATES = Object.freeze({
  hunger: 100 / (6 * 3600),
  happiness: 100 / (8 * 3600),
  energy: 100 / (9 * 3600),
  cleanliness: 100 / (12 * 3600),
})

/** Стартовые значения шкал для только что выбранного питомца. */
export const STAT_START = Object.freeze({
  hunger: 90,
  happiness: 90,
  energy: 90,
  cleanliness: 90,
})

/** Максимальный множитель роста от уровня (×1.5). */
export const MAX_LEVEL_SCALE = 1.5
/** Прирост масштаба за уровень (+5%). */
export const LEVEL_SCALE_STEP = 0.05

const MIN = 0
const MAX = 100

/** Ограничивает число диапазоном [min, max]. */
export function clamp(value, min = MIN, max = MAX) {
  if (Number.isNaN(value)) return min
  return Math.min(max, Math.max(min, Number(value)))
}

/**
 * Создаёт начальное состояние нового питомца.
 *
 * @param {'cat'|'fox'} species Вид питомца.
 * @param {string} name Имя питомца (может быть пустым).
 * @param {string} [owner=''] Имя владельца (для приветствия).
 * @param {number} [now=Date.now()] Таймстамп старта (мс).
 * @returns {object} Свежее состояние.
 */
export function createInitialState(species = 'cat', name = '', owner = '', now = Date.now()) {
  return {
    pet: {
      species,
      name,
      level: 1,
      xp: 0,
      // Нормализованный масштаб модели: scene/pet вычисляет его один раз по
      // bounding box и кладёт сюда, чтобы у кота и лисы размеры совпадали.
      // Рост от уровня хранится НЕ здесь, а выводится из level через levelScale().
      scale: 1,
    },
    stats: { ...STAT_START },
    meta: {
      coins: 0,
      owner,
    },
    lastUpdate: now,
  }
}

/**
 * Применяет офлайн-догон: убавляет все четыре шкалы за прошедшие секунды.
 *
 * @param {object} state Текущее состояние.
 * @param {number} seconds Прошедшие секунды (ms → /1000 перед вызовом).
 * @returns {object} Новое состояние со сниженными шкалами и сдвинутым lastUpdate.
 */
export function applyDecay(state, seconds) {
  const elapsed = clamp(Math.max(0, Number(seconds) || 0), 0, MAX_CATCHUP_SECONDS)
  const base = state && state.stats ? state.stats : {}

  const stats = {}
  for (const key of STAT_KEYS) {
    const current = Number.isFinite(Number(base[key])) ? Number(base[key]) : MAX
    stats[key] = clamp(current - DECAY_RATES[key] * elapsed, MIN, MAX)
  }

  const lastUpdate = Number.isFinite(Number(state && state.lastUpdate))
    ? Number(state.lastUpdate)
    : 0

  return {
    ...(state || {}),
    stats,
    lastUpdate: lastUpdate + elapsed * 1000,
  }
}

/** Опыт, необходимый для достижения следующего уровня (линейно растёт). */
export function xpToNext(level) {
  return Math.max(1, Math.floor(Number(level) || 1)) * 20
}

/**
 * Множитель размера питомца от уровня: +5% за уровень, максимум ×1.5.
 * @param {number} level Уровень (≥ 1).
 * @returns {number} Множитель в диапазоне [1, 1.5].
 */
export function levelScale(level) {
  const lvl = Math.max(1, Math.floor(Number(level) || 1))
  return Math.min(MAX_LEVEL_SCALE, 1 + LEVEL_SCALE_STEP * (lvl - 1))
}

/**
 * Добавляет опыт; при переполнении поднимает уровень (возможно несколько раз).
 * @param {object} state Текущее состояние.
 * @param {number} amount Опыт для добавления.
 * @returns {{state:object, leveledUp:boolean}}
 */
export function applyXp(state, amount) {
  const gained = Math.max(0, Number(amount) || 0)
  if (gained === 0) return { state, leveledUp: false }

  const pet = { ...(state.pet || {}) }
  let xp = Math.max(0, Number(pet.xp) || 0)
  let level = Math.max(1, Math.floor(Number(pet.level) || 1))
  let leveledUp = false

  xp += gained
  while (xp >= xpToNext(level)) {
    xp -= xpToNext(level)
    level += 1
    leveledUp = true
  }

  return { state: { ...state, pet: { ...pet, xp, level } }, leveledUp }
}