import { createScene } from './scene.js'
import { createPet } from './pet.js'
import { createParticles } from './particles.js'
import { createMinigame } from './minigame.js'
import { equipAccessories } from './accessories.js'
import { createState, applyDecay, SPECIES, levelScale } from './state.js'
import { loadState, saveState } from './storage.js'
import { performAction } from './actions.js'
import { say } from './personality.js'
import { playSound } from './audio.js'
import { ITEMS, buyItem, useItem } from './shop.js'
import { PERSONAL } from './personal.js'

const $ = selector => document.querySelector(selector)
const selection = $('#selection')
const game = $('#game')
const canvas = $('#scene')
const form = $('#adopt')
const choices = $('#choices')
const status = $('#selection-status')
const dialog = $('#dialog')
const dialogTitle = $('#dialog-title')
const dialogBody = $('#dialog-body')

let state = loadState()
let scene = null
let pet = null
let particles = null
let minigame = null
let lastTick = Date.now()
let lastSaved = 0
let clickAt = 0
let speechTimer = 0
let toastTimer = 0
let loading = false
let nextIdleAt = 0
const cooldowns = new Map()

const meters = {
  hunger: ['Сытость', '🍎', '#79b86d'],
  happiness: ['Настроение', '✨', '#e7aa5d'],
  energy: ['Энергия', '⚡', '#6faed9'],
  cleanliness: ['Чистота', '🫧', '#66bfd0'],
  boredom: ['Скука', '🫥', '#aa91c9'],
}

for (const [id, [label, emoji, color]] of Object.entries(meters)) {
  const row = document.createElement('div')
  row.className = 'meter'
  row.innerHTML = `<div class="meter-head"><span>${emoji} ${label}</span><b data-value="${id}">0</b></div><div class="meter-track"><i data-meter="${id}"></i></div>`
  $('#meters').append(row)
  row.querySelector('[data-meter]').style.backgroundColor = color
}

for (const [id, info] of Object.entries(SPECIES)) {
  const label = document.createElement('label')
  label.className = `choice${id === 'cat' ? ' selected' : ''}`
  label.innerHTML = `<input type="radio" name="species" value="${id}" ${id === 'cat' ? 'checked' : ''}><span class="choice-emoji">${info.emoji}</span><strong>${info.label}</strong>`
  label.querySelector('input').addEventListener('change', () => {
    document.querySelectorAll('.choice').forEach(item => item.classList.remove('selected'))
    label.classList.add('selected')
  })
  choices.append(label)
}

function showSpeech(text, duration = 2600) {
  const element = $('#speech')
  if (!element) return
  element.textContent = text
  element.hidden = false
  clearTimeout(speechTimer)
  speechTimer = setTimeout(() => { element.hidden = true }, duration)
}

function showToast(text) {
  const element = $('#toast')
  element.textContent = text
  element.classList.add('visible')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => element.classList.remove('visible'), 2300)
}

function updateHUD() {
  if (!state) return
  $('#pet-name').textContent = state.pet.name
  const species = SPECIES[state.pet.species] ?? SPECIES.cat
  $('#pet-detail').textContent = `${species.emoji} ${species.label} · уровень ${state.pet.level}`
  $('#coins').textContent = `🪙 ${state.meta.coins}`
  $('#together').textContent = `Мы вместе уже ${state.progress.daysTogether} ${pluralDays(state.progress.daysTogether)}`
  const condition = state.stats.sick ? 'Сегодня нужен особый уход' : state.stats.sleeping ? 'Сладких снов' : state.pet.personality ? personalityLabel(state.pet.personality) : ''
  $('#condition').textContent = condition
  const target = state.pet.level * 100
  $('#xp').max = target
  $('#xp').value = state.pet.xp
  $('#xp-value').textContent = `${state.pet.xp} / ${target}`
  for (const id of Object.keys(meters)) {
    const value = Math.round(state.stats[id] ?? 0)
    $(`[data-value="${id}"]`).textContent = value
    $(`[data-meter="${id}"]`).style.width = `${Math.max(0, Math.min(100, value))}%`
  }
  document.querySelector('[data-action="sleep"]').textContent = state.stats.sleeping ? '☀️ Проснуться' : '😴 Спать'
  document.querySelectorAll('[data-action]').forEach(button => {
    button.disabled = loading || Boolean(minigame?.active) || (cooldowns.get(button.dataset.action) ?? 0) > performance.now()
  })
  $('#sound').textContent = state.settings.sound ? '🔊' : '🔇'
  $('#sound').setAttribute('aria-pressed', String(state.settings.sound))
}

function personalityLabel(id) {
  return ({ affectionate: 'Ласковый характер', playful: 'Игривый характер', sleepy: 'Сонный характер', gluttonous: 'Любит поесть' })[id] ?? ''
}
function pluralDays(days) {
  const n = Math.abs(days) % 100
  if (n >= 11 && n <= 14) return 'дней'
  return ({ 1: 'день', 2: 'дня', 3: 'дня', 4: 'дня' })[n % 10] ?? 'дней'
}

function persist() {
  if (state) saveState(state)
  lastSaved = Date.now()
}

function applyResult(result) {
  if (!result.ok) { showToast(result.message); return }
  scheduleIdle()
  pet?.play(result.role, ['idle', 'sleep'].includes(result.role) ? undefined : 1.6)
  playSound(state.settings.sound ? result.sound : null)
  if (result.particle && particles && pet) particles.emit(result.particle, pet.speechPosition())
  showSpeech(result.message)
  if (result.levelUp) {
    pet?.setScale(levelScale(state.pet.level))
    showToast('Питомец вырос! ⭐')
    playSound(state.settings.sound ? 'levelup' : null)
    particles?.emit('star', pet?.speechPosition())
  }
  state.pet.scale = levelScale(state.pet.level)
  updateHUD()
  persist()
}

async function startGame(nextState) {
  if (loading) return
  loading = true
  state = nextState
  clearTimeout(speechTimer)
  $('#speech').hidden = true
  minigame?.dispose()
  particles?.dispose()
  pet?.dispose()
  scene?.dispose()
  scene = pet = particles = minigame = null
  cooldowns.clear()
  lastTick = state.lastUpdate
  selection.hidden = true
  game.hidden = false
  updateHUD()
  const sceneStatus = $('#scene-status')
  sceneStatus.hidden = false
  sceneStatus.textContent = 'Загружаем питомца…'
  try {
    scene = createScene(canvas, { onTap: handleTap, onFrame: handleFrame })
    particles = createParticles(scene.scene)
    pet = await createPet(state.pet.species)
    scene.scene.add(pet.object)
    pet.setScale(state.pet.scale || levelScale(state.pet.level))
    equipAccessories(pet, state.meta.equipped)
    minigame = createMinigame(scene.scene, {
      onHit(_score, position) {
        particles.emit('star', position)
        playSound(state.settings.sound ? 'hit' : null)
        pet.play('jump', 0.6)
      },
      onUpdate(seconds, score) {
        $('#ball-hud').hidden = false
        $('#ball-hud').textContent = `🎯 ${score} · ${seconds} с`
      },
      onFinish(score) {
        $('#ball-hud').hidden = true
        const result = performAction(state, 'minigame', score)
        applyResult(result)
        if (result.ok && !result.levelUp) showToast(`Поймано мячей: ${score} · +${score} 🪙`)
      },
    })
    if (state.stats.sleeping) pet.play('sleep')
    sceneStatus.hidden = true
    showSpeech(PERSONAL.greeting(state.pet.name, state.settings.ownerName), 4200)
    scheduleIdle()
  } catch (error) {
    console.error(error)
    sceneStatus.textContent = 'Не удалось открыть 3D-сцену. Проверь поддержку WebGL и обнови страницу.'
  } finally {
    loading = false
  }
  updateHUD()
  persist()
}

function scheduleIdle() {
  nextIdleAt = Date.now() + 8000 + Math.random() * 7000
}

function idleBehavior(now) {
  if (!pet || game.hidden || state.stats.sleeping || minigame?.active || now < nextIdleAt) return
  scheduleIdle()
  const { sick, hunger, energy, cleanliness, happiness, boredom } = state.stats
  const mood = sick ? 'sick' : hunger < 30 ? 'hungry' : energy < 25 ? 'tired' :
    cleanliness < 25 ? 'dirty' : happiness < 30 ? 'sad' : boredom > 70 ? 'play' : 'idle'
  const role = mood === 'hungry' ? 'call' : mood === 'tired' ? 'sit' :
    ['idle', 'walk', 'sit'][Math.floor(Math.random() * 3)]
  pet.play(role, 2)
  showSpeech(say(state, mood))
}

function handleFrame(dt, time) {
  pet?.update(dt, time)
  minigame?.update(dt)
  particles?.update(dt)
  if (scene && pet) {
    const projected = scene.project(pet.speechPosition())
    const bubble = $('#speech')
    bubble.style.visibility = projected.visible ? 'visible' : 'hidden'
    if (!bubble.hidden && projected.visible) {
      bubble.style.left = `${projected.x}px`
      bubble.style.top = `${projected.y}px`
    }
  }
  if (scene && pet) pet.look(scene.pointerX)
  const now = Date.now()
  if (now - lastTick >= 1000) {
    const seconds = (now - lastTick) / 1000
    applyDecay(state, seconds)
    lastTick = now
    scene.setMood(state.stats.sick ? 1 : (1 - state.stats.happiness / 100) * 0.5)
    idleBehavior(now)
    updateHUD()
  }
  if (!loading && now - lastSaved >= 5000) persist()
}

function handleTap(raycaster) {
  if (minigame?.active) { minigame.hit(raycaster); return }
  const now = Date.now()
  if (now - clickAt < 2000 || state.stats.sleeping) return
  if (!pet?.hit(raycaster)) return
  clickAt = now
  applyResult(performAction(state, 'pet'))
}

form.addEventListener('submit', event => {
  event.preventDefault()
  const data = new FormData(form)
  const species = data.get('species')
  const petName = String(data.get('pet') || '').trim()
  const owner = String(data.get('owner') || '').trim()
  const next = state
    ? { ...state, pet: { ...state.pet, species, name: petName || SPECIES[species].label }, settings: { ...state.settings, ownerName: owner } }
    : createState(species, petName, owner)
  void startGame(next)
})

for (const button of document.querySelectorAll('[data-action]')) {
  button.addEventListener('click', () => {
    const id = button.dataset.action
    if (loading || minigame?.active) return
    if (id === 'minigame') {
      if (state.stats.sleeping || state.stats.energy < 15) return showToast('Нужно проснуться и набраться сил.')
      minigame?.start()
      updateHUD()
      return
    }
    const result = performAction(state, id)
    if (result.ok) cooldowns.set(id, performance.now() + 1500)
    applyResult(result)
    if (result.ok) setTimeout(updateHUD, 1500)
  })
}

$('#sound').addEventListener('click', () => {
  state.settings.sound = !state.settings.sound
  $('#sound').textContent = state.settings.sound ? '🔊' : '🔇'
  if (state.settings.sound) playSound('pet')
  persist()
})
$('#letter').addEventListener('click', () => {
  dialogTitle.textContent = 'Письмо для тебя'
  dialogBody.replaceChildren(...PERSONAL.letter(state.pet.name, state.settings.ownerName).map(line => {
    const paragraph = document.createElement('p')
    paragraph.textContent = line
    return paragraph
  }))
  dialog.showModal()
})
$('#shop').addEventListener('click', renderShop)
$('#change').addEventListener('click', () => {
  if (loading || minigame?.active) return
  form.elements.species.value = state.pet.species
  form.elements.pet.value = state.pet.name
  form.elements.owner.value = state.settings.ownerName
  choices.querySelectorAll('input').forEach(input => input.closest('label').classList.toggle('selected', input.checked))
  game.hidden = true
  selection.hidden = false
})

function renderShop() {
  dialogTitle.textContent = 'Маленький магазин'
  dialogBody.innerHTML = ITEMS.map(item => {
    const owned = item.type === 'food' ? (state.meta.inventory[item.id] ?? 0) : state.meta.accessories.includes(item.id) ? 'куплено' : ''
    const equipped = state.meta.equipped.includes(item.id)
    const buy = item.type === 'food' || !owned ? `<button data-shop="buy" data-id="${item.id}">Купить · ${item.price} 🪙</button>` : ''
    const use = owned ? `<button data-shop="use" data-id="${item.id}">${item.type === 'food' ? `Использовать (${owned})` : equipped ? 'Снять' : 'Надеть'}</button>` : ''
    return `<article class="shop-item"><span class="shop-emoji">${item.emoji}</span><div><b>${item.label}</b><small>${item.description}</small></div><div>${buy}${use}</div></article>`
  }).join('')
  dialogBody.querySelectorAll('[data-shop]').forEach(button => button.addEventListener('click', () => {
    const id = button.dataset.id
    const result = button.dataset.shop === 'buy' ? buyItem(state, id) : useItem(state, id)
    if (result.ok) { equipAccessories(pet, state.meta.equipped); updateHUD(); persist(); renderShop() }
    dialogBody.querySelector('[role="status"]').textContent = result.message
  }))
  const notice = document.createElement('p')
  notice.setAttribute('role', 'status')
  dialogBody.append(notice)
  if (!dialog.open) dialog.showModal()
}

status.textContent = ''
form.querySelector('button[type="submit"]').disabled = false
if (state) void startGame(state)
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})

globalThis.addEventListener('beforeunload', persist)
