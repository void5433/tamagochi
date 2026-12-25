export const xpTarget = level => level * 100
export const levelScale = level => Math.min(1.5, 1 + (level - 1) * 0.05)

export function updateAchievements(state, action) {
  const earned = state.progress.achievements
  const milestones = {
    firstCare: Boolean(action),
    firstGame: action === 'minigame',
    firstGrowth: state.pet.level >= 2,
    firstWeek: state.progress.daysTogether >= 7,
  }
  for (const [id, reached] of Object.entries(milestones)) {
    if (reached && !earned.includes(id)) earned.push(id)
  }
}

export function reward(state, coins, xp, action) {
  state.meta.coins += coins
  state.pet.xp += xp
  const original = state.pet.level
  while (state.pet.xp >= xpTarget(state.pet.level)) {
    state.pet.xp -= xpTarget(state.pet.level)
    state.pet.level++
  }
  state.pet.scale = levelScale(state.pet.level)
  updateAchievements(state, action)
  return state.pet.level > original
}
