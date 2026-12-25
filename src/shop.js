import { clamp } from './state.js'

export const ITEMS = [
  { id: 'fish', label: 'Рыбка', emoji: '🐟', price: 4, type: 'food', description: '+35 сытости', effects: { hunger: 35 } },
  { id: 'milk', label: 'Молоко', emoji: '🥛', price: 5, type: 'food', description: '+20 сытости, +10 настроения', effects: { hunger: 20, happiness: 10 } },
  { id: 'vitamin', label: 'Витаминка', emoji: '💊', price: 8, type: 'food', description: 'Лечит и даёт +25 энергии', effects: { energy: 25 } },
  { id: 'bow', label: 'Бантик', emoji: '🎀', price: 10, type: 'accessory', description: 'Украшение для головы' },
  { id: 'hat', label: 'Шляпка', emoji: '👒', price: 15, type: 'accessory', description: 'Шляпка для прогулок' },
  { id: 'scarf', label: 'Шарфик', emoji: '🧣', price: 12, type: 'accessory', description: 'Мягкий шарфик' },
]

export function buyItem(state, id) {
  const item = ITEMS.find(entry => entry.id === id)
  if (!item) return { ok: false, message: 'Товар недоступен.' }
  const { meta } = state
  if (meta.accessories.includes(id)) return { ok: false, message: 'Украшение уже куплено.' }
  if (meta.coins < item.price) return { ok: false, message: 'Пока не хватает монет.' }
  meta.coins -= item.price
  if (item.type === 'food') meta.inventory[id] = (meta.inventory[id] ?? 0) + 1
  else meta.accessories.push(id)
  return { ok: true, message: 'Покупка в инвентаре.' }
}

export function useItem(state, id) {
  const item = ITEMS.find(entry => entry.id === id)
  if (!item) return { ok: false, message: 'Предмет недоступен.' }
  const { meta, stats } = state
  if (item.type === 'accessory') {
    if (!meta.accessories.includes(id)) return { ok: false, message: 'Сначала купи украшение.' }
    const index = meta.equipped.indexOf(id)
    if (index === -1) meta.equipped.push(id)
    else meta.equipped.splice(index, 1)
    return { ok: true, message: index === -1 ? 'Украшение надето.' : 'Украшение снято.' }
  }
  if (!meta.inventory[id]) return { ok: false, message: 'Предметов больше нет.' }
  if (stats.sleeping) return { ok: false, message: 'Питомец спит.' }
  if (--meta.inventory[id] === 0) delete meta.inventory[id]
  for (const [key, delta] of Object.entries(item.effects)) stats[key] = clamp(stats[key] + delta)
  if (id === 'vitamin') {
    stats.sick = false
    stats.dirtySeconds = 0
  }
  return { ok: true, message: 'Спасибо за угощение!' }
}
