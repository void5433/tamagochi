/**
 * storage.js — сохранение и загрузка состояния тамагочи из localStorage.
 *
 * Ключ хранения: `tamagotchi-v2`. Модуль не зависит от браузерных глобалок
 * напрямую: используется `globalThis.localStorage`, поэтому код остаётся
 * безопасным и в тестовом/SSR-окружении (вернёт null/undefined).
 */

import { STAT_KEYS, clamp, applyDecay } from './state.js'

/** Ключ localStorage, под которым хранится состояние. */
export const KEY = 'tamagotchi-v2'

/** Допустимые виды питомцев (значения species). */
const SPECIES = new Set(['cat', 'fox'])

/**
 * Доступ к localStorage с защитой от исключений (приватный режим, запрет).
 * @returns {Storage|undefined}
 */
function storage() {
  try {
    return globalThis.localStorage || undefined
  } catch {
    return undefined
  }
}

/**
 * Проверяет и нормализует сырое (распарсенное) состояние.
 * Возвращает валидный объект или `null`, если данные повреждены настолько,
 * что их нельзя использовать (например, это вообще не объект).
 *
 * Отсутствующие поля заполняются безопасными значениями по умолчанию,
 * числовые поля приводятся к диапазонам и числовому типу.
 *
 * @param {unknown} raw Данные из JSON.parse.
 * @returns {object|null} Нормализованное состояние или null.
 */
function normalize(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null

  const pet = raw.pet && typeof raw.pet === 'object' ? raw.pet : {}
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {}
  const meta = raw.meta && typeof raw.meta === 'object' ? raw.meta : {}

  const species = SPECIES.has(pet.species) ? pet.species : 'cat'

  const normalizedStats = {}
  for (const key of STAT_KEYS) {
    const value = Number(stats[key])
    normalizedStats[key] = Number.isFinite(value) ? clamp(value) : 0
  }

  return {
    pet: {
      species,
      name: typeof pet.name === 'string' ? pet.name : '',
      level: Math.max(1, Math.floor(Number(pet.level) || 1)),
      xp: Math.max(0, Number(pet.xp) || 0),
      scale: Number.isFinite(Number(pet.scale)) && Number(pet.scale) > 0 ? Number(pet.scale) : 1,
    },
    stats: normalizedStats,
    meta: {
      coins: Math.max(0, Number(meta.coins) || 0),
      owner: typeof meta.owner === 'string' ? meta.owner : '',
    },
    lastUpdate: Number.isFinite(Number(raw.lastUpdate)) ? Number(raw.lastUpdate) : Date.now(),
  }
}

/**
 * Сохраняет состояние в localStorage.
 *
 * @param {object} state Состояние для сохранения.
 * @returns {boolean} true, если сохранение удалось; false — если хранилище недоступно.
 */
export function save(state) {
  const store = storage()
  if (!store) return false
  try {
    store.setItem(KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

/**
 * Загружает состояние из localStorage.
 *
 * @param {{ catchUp?: boolean, now?: number }} [options]
 *   - `catchUp` — применить офлайн-догон (applyDecay) по прошедшему времени.
 *   - `now`    — таймстамп «сейчас» (мс), по умолчанию Date.now().
 * @returns {object|null}
 *   Сохранённое состояние (после нормализации и, если запрошено, догона),
 *   либо `null`, когда запись отсутствует или не читается.
 *
 * Догон ограничен семью сутками внутри `applyDecay`; при `catchUp: true`
 * lastUpdate в возвращённом состоянии сдвигается к `now`.
 */
export function load(options = {}) {
  const { catchUp = false, now = Date.now() } = options
  const store = storage()
  if (!store) return null
  try {
    const raw = store.getItem(KEY)
    if (!raw) return null

    const state = normalize(JSON.parse(raw))
    if (!state) return null

    if (catchUp) {
      const elapsedSeconds = Math.max(0, now - state.lastUpdate) / 1000
      return applyDecay(state, elapsedSeconds)
    }

    return state
  } catch {
    return null
  }
}