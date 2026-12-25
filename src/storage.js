import { PERSONALITIES } from './personality.js'
import { levelScale, xpTarget } from './progression.js'
import { ITEMS } from './shop.js'
import { SPECIES, STAT_KEYS, applyDecay, clamp, createState } from './state.js'

export const KEY = 'tamagotchi-v2'

const food = ITEMS.filter(item => item.type === 'food')
const accessory = ITEMS.filter(item => item.type === 'accessory')
const owns = (array, id) => Array.isArray(array) && array.includes(id)
const timestamp = (value, fallback) => Number.isFinite(value) && value >= 0 ? value : fallback

function amount(value, fallback = 0) {
  return Number.isFinite(value) ? Math.max(0, Math.min(Number.MAX_SAFE_INTEGER, value)) : fallback
}

function normalize(raw, now) {
  if (!raw?.pet || typeof raw.pet !== 'object' || Array.isArray(raw.pet)) return null
  if (raw.version != null && raw.version !== 2) return null

  const { pet, stats = {}, meta = {}, progress = {}, settings = {} } = raw
  const species = Object.hasOwn(SPECIES, pet.species) ? pet.species : 'cat'
  const name = typeof pet.name === 'string' ? pet.name : ''
  const ownerName = settings?.ownerName ?? meta?.owner
  const lastUpdate = Math.min(now, timestamp(raw.lastUpdate, now))
  const state = createState(species, name, typeof ownerName === 'string' ? ownerName : '', lastUpdate)

  state.pet.personality = Object.hasOwn(PERSONALITIES, pet.personality) ? pet.personality : state.pet.personality
  state.pet.level = Math.max(1, Math.floor(amount(pet.level, 1)))
  state.pet.xp = Math.min(amount(pet.xp), xpTarget(state.pet.level) - 1)
  state.pet.scale = levelScale(state.pet.level)

  for (const key of STAT_KEYS) {
    if (Number.isFinite(stats?.[key])) state.stats[key] = clamp(stats[key])
  }
  state.stats.sick = stats?.sick === true
  state.stats.dirtySeconds = amount(stats?.dirtySeconds)
  state.stats.sleeping = (stats?.sleeping ?? raw.sleeping) === true

  state.meta.coins = Math.floor(amount(meta?.coins))
  for (const { id } of food) {
    const quantity = Math.floor(amount(meta?.inventory?.[id]))
    if (quantity > 0) state.meta.inventory[id] = quantity
  }
  for (const { id } of accessory) {
    if (!owns(meta?.accessories, id)) continue
    state.meta.accessories.push(id)
    if (owns(meta?.equipped, id)) state.meta.equipped.push(id)
  }

  state.progress.firstStart = Math.min(lastUpdate, timestamp(progress?.firstStart, lastUpdate))
  if (Array.isArray(progress?.achievements)) {
    state.progress.achievements = [...new Set(progress.achievements.filter(value => typeof value === 'string'))]
  }
  if (typeof settings?.sound === 'boolean') state.settings.sound = settings.sound
  if (typeof settings?.theme === 'string' && settings.theme) state.settings.theme = settings.theme
  return state
}

export function loadState(now = Date.now()) {
  try {
    const raw = globalThis.localStorage?.getItem(KEY)
    if (!raw) return null
    const state = normalize(JSON.parse(raw), now)
    if (!state) return null
    applyDecay(state, (now - state.lastUpdate) / 1000)
    state.lastUpdate = now
    return state
  } catch {
    return null
  }
}

export function saveState(state) {
  try {
    const store = globalThis.localStorage
    if (!store) return false
    store.setItem(KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
