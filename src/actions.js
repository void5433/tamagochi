import { say } from './personality.js'
import { reward } from './progression.js'
import { clamp } from './state.js'

const ACTIONS = {
  feed: { effects: { hunger: 25, happiness: 5 }, coins: 1, xp: 5, role: 'eat', particle: 'heart' },
  play: { effects: { happiness: 20, energy: -10, hunger: -8, boredom: -25 }, coins: 3, xp: 8, role: 'run', particle: 'star' },
  sleep: { effects: {}, coins: 1, xp: 2, role: 'sleep' },
  wash: { effects: { cleanliness: 30 }, coins: 2, xp: 4, role: 'wash', particle: 'bubble' },
  pet: { effects: { happiness: 2, boredom: -2 }, coins: 1, xp: 2, role: 'jump', particle: 'heart' },
  minigame: { effects: { happiness: 12, energy: -8, hunger: -5, boredom: -30 }, role: 'jump', particle: 'star' },
}

function rejected(message) {
  return { ok: false, message, role: null, particle: null, sound: null, levelUp: false }
}

export function performAction(state, id, points = 0) {
  if (!Object.hasOwn(ACTIONS, id)) return rejected('Это действие недоступно.')
  const stats = state.stats
  if (id === 'sleep' && stats.sleeping) {
    stats.sleeping = false
    return { ok: true, message: say(state, 'wake'), role: 'idle', sound: 'wake', levelUp: false }
  }
  if (stats.sleeping) return rejected('Я пока сплю. Разбуди меня, если хочешь поиграть.')
  if (id === 'play' && stats.energy < 10) return rejected('Я устал. Давай сначала отдохнём.')

  const action = ACTIONS[id]
  for (const [key, delta] of Object.entries(action.effects)) {
    stats[key] = clamp(stats[key] + delta)
  }
  if (id === 'feed' || id === 'wash') {
    stats.sick = false
    stats.dirtySeconds = 0
  }
  if (id === 'sleep') stats.sleeping = true

  const score = Number.isSafeInteger(points) ? Math.max(0, points) : 0
  const coins = id === 'minigame' ? score : action.coins
  const xp = id === 'minigame' ? score * 3 + 5 : action.xp
  return {
    ok: true,
    message: say(state, id),
    role: action.role,
    particle: action.particle,
    sound: id,
    levelUp: reward(state, coins, xp, id),
  }
}
