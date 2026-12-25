import { PERSONAL } from './personal.js'

export const PERSONALITIES = {
  affectionate: { label: 'Ласковый', decay: { happiness: 1.25 }, phrase: 'Можно поближе к тебе?' },
  playful: { label: 'Игривый', decay: { boredom: 1.4 }, phrase: 'Давай играть!' },
  sleepy: { label: 'Сонный', decay: { energy: 1.35 }, phrase: 'Я бы ещё чуть-чуть подремал.' },
  gluttonous: { label: 'Любит поесть', decay: { hunger: 1.35 }, phrase: 'А чем сегодня угостишь?' },
}

export function personalityFor(state) {
  return PERSONALITIES[state.pet.personality] ?? PERSONALITIES.affectionate
}

export function say(state, mood) {
  if (['idle', 'happy', 'click'].includes(mood) && Math.random() < 0.35) return personalityFor(state).phrase
  const phrases = PERSONAL.phrases[mood] ?? PERSONAL.phrases.idle
  return phrases[Math.floor(Math.random() * phrases.length)]
}
