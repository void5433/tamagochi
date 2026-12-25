import { PERSONALITIES, personalityFor } from './personality.js'
import { updateAchievements } from './progression.js'

export { levelScale } from './progression.js'

export const SPECIES = Object.freeze({
  cat: { label: 'Кошка', emoji: '🐱' },
  fox: { label: 'Лиса', emoji: '🦊' },
  rabbit: { label: 'Кролик', emoji: '🐰' },
  owl: { label: 'Сова', emoji: '🦉' },
})

export const DAY_MS = 24 * 60 * 60 * 1000
export const MAX_CATCHUP_SECONDS = 7 * DAY_MS / 1000
export const DECAY_RATES = Object.freeze({
  hunger: 100 / (6 * 3600),
  happiness: 100 / (8 * 3600),
  energy: 100 / (9 * 3600),
  cleanliness: 100 / (12 * 3600),
  boredom: 100 / (5 * 3600),
})

export const STAT_KEYS = Object.freeze(Object.keys(DECAY_RATES))

export function clamp(value, min = 0, max = 100) {
  return Math.min(max, Math.max(min, Number(value) || 0))
}

export function createState(species = 'cat', name = '', ownerName = '', now = Date.now()) {
  const kind = Object.hasOwn(SPECIES, species) ? species : 'cat'
  const personalities = Object.keys(PERSONALITIES)
  const personality = personalities[Math.floor(Math.random() * personalities.length)]
  return {
    version: 2,
    pet: {
      species: kind,
      name: name.trim() || SPECIES[kind].label,
      personality,
      level: 1,
      xp: 0,
      scale: 1,
    },
    stats: {
      hunger: 90,
      happiness: 90,
      energy: 90,
      cleanliness: 90,
      boredom: 10,
      sick: false,
      sleeping: false,
      dirtySeconds: 0,
    },
    meta: { coins: 0, inventory: {}, accessories: [], equipped: [] },
    progress: { firstStart: now, daysTogether: 0, achievements: [] },
    settings: { sound: true, ownerName: ownerName.trim(), theme: 'spring' },
    lastUpdate: now,
  }
}

export function applyDecay(state, seconds) {
  const elapsed = Number(seconds)
  const duration = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0
  const activeSeconds = Math.min(duration, MAX_CATCHUP_SECONDS)
  const stats = state.stats
  const rates = personalityFor(state).decay
  const asleepSeconds = stats.sleeping ? activeSeconds : 0

  stats.hunger = clamp(stats.hunger - DECAY_RATES.hunger * (rates.hunger ?? 1) * activeSeconds)
  const cleaningRate = DECAY_RATES.cleanliness * (rates.cleanliness ?? 1)
  const secondsAtZero = Math.max(0, activeSeconds - stats.cleanliness / cleaningRate)
  stats.cleanliness = clamp(stats.cleanliness - cleaningRate * activeSeconds)

  if (stats.sleeping) {
    stats.energy = clamp(stats.energy + 4 * asleepSeconds)
    stats.happiness = clamp(stats.happiness + 1.5 * asleepSeconds)
    stats.boredom = clamp(stats.boredom - 1.5 * asleepSeconds)
  } else {
    stats.energy = clamp(stats.energy - DECAY_RATES.energy * (rates.energy ?? 1) * activeSeconds)
    stats.happiness = clamp(stats.happiness - DECAY_RATES.happiness * (rates.happiness ?? 1) * activeSeconds)
    stats.boredom = clamp(stats.boredom + DECAY_RATES.boredom * (rates.boredom ?? 1) * activeSeconds)
  }

  stats.dirtySeconds = stats.cleanliness === 0 ? (stats.dirtySeconds ?? 0) + secondsAtZero : 0
  if (stats.dirtySeconds >= 1800) stats.sick = true
  state.lastUpdate += duration * 1000
  state.progress.daysTogether = Math.max(0, Math.floor((state.lastUpdate - state.progress.firstStart) / DAY_MS))
  updateAchievements(state)
  return state
}
