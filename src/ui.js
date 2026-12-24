/**
 * ui.js — интерфейс тамагочи на чистом DOM (без сборщика и без React).
 *
 * Два экрана:
 *   1. Выбор питомца: кошка/лиса + имя питомца + имя владельца.
 *   2. Игра: сцена (stage) + HUD-панель со шкалами, опытом, монетами и кнопками.
 *
 * HUD — отдельная колонка рядом со сценой (flex), поэтому не перекрывает 3D.
 * Реплики питомца показываются HTML-пузырём над головой (позицию считает
 * main.js через camera.project — здесь только DOM-обёртка `setBubblePosition`).
 */

import { ACTION_IDS, cooldownKey } from './actions.js'
import { xpToNext } from './state.js'

/** Подписи шкал (позже вынесем в locale/*.json). */
export const STAT_LABELS = Object.freeze({
  hunger: 'Сытость',
  happiness: 'Настроение',
  energy: 'Энергия',
  cleanliness: 'Чистота',
})

const STAT_COLORS = Object.freeze({
  hunger: '#5aa24e',
  happiness: '#f2a33c',
  energy: '#4c9ee0',
  cleanliness: '#5cb8d8',
})

const SPECIES_LABELS = Object.freeze({
  cat: 'Кошка',
  fox: 'Лиса',
})

const SPECIES_EMOJI = Object.freeze({
  cat: '🐱',
  fox: '🦊',
})

/**
 * Точка входа UI. Управляет переключением экранов внутри контейнера.
 *
 * @param {HTMLElement} container Контейнер панели.
 * @returns {{
 *   showSelection:(opts:{onConfirm:(p:{species:string,name:string,owner:string})=>void})=>object,
 *   showGame:(opts:{onAction:(actionId:string)=>void, cooldowns:object})=>object,
 *   destroy:()=>void
 * }}
 */
export function createUI(container) {
  injectStyles()

  let currentView = null

  function clear() {
    if (currentView && typeof currentView.destroy === 'function') currentView.destroy()
    currentView = null
    while (container.firstChild) container.removeChild(container.firstChild)
  }

  return {
    /** Экран выбора: `onConfirm({ species, name, owner })`. */
    showSelection(handlers) {
      clear()
      currentView = renderSelection(container, handlers)
      return currentView
    },

    /** Игровой экран: возвращает handle со `stage` и методами HUD/пузыря/тоста. */
    showGame(handlers) {
      clear()
      currentView = renderGame(container, handlers)
      return currentView
    },

    destroy() {
      clear()
    },
  }
}

/** --- Экран выбора --- */

function renderSelection(container, { onConfirm }) {
  const root = el('div', 'tama-select')
  const inner = el('div', 'tama-select-inner')

  const title = el('h2', 'tama-select-title', 'Выбери питомца')

  let species = 'cat'
  const cards = el('div', 'tama-cards')
  const cardEls = {}
  for (const sp of ['cat', 'fox']) {
    const card = el('button', 'tama-card')
    card.type = 'button'
    card.dataset.species = sp
    card.setAttribute('aria-pressed', sp === species ? 'true' : 'false')
    if (sp === species) card.classList.add('is-selected')

    const emoji = el('span', 'tama-emoji', SPECIES_EMOJI[sp])
    const label = el('span', 'tama-card-label', SPECIES_LABELS[sp])
    card.append(emoji, label)

    card.addEventListener('click', () => {
      species = sp
      for (const id of Object.keys(cardEls)) {
        cardEls[id].classList.toggle('is-selected', id === sp)
        cardEls[id].setAttribute('aria-pressed', id === sp ? 'true' : 'false')
      }
    })
    cardEls[sp] = card
    cards.appendChild(card)
  }

  const nameInput = el('input', 'tama-name')
  nameInput.type = 'text'
  nameInput.maxLength = 20
  nameInput.placeholder = 'Имя питомца'
  nameInput.setAttribute('aria-label', 'Имя питомца')
  nameInput.autocomplete = 'off'

  const ownerInput = el('input', 'tama-name')
  ownerInput.type = 'text'
  ownerInput.maxLength = 24
  ownerInput.placeholder = 'Твоё имя (владелец)'
  ownerInput.setAttribute('aria-label', 'Имя владельца')
  ownerInput.autocomplete = 'off'

  const confirm = el('button', 'tama-confirm', 'Начать')
  confirm.type = 'button'

  function submit() {
    const name = nameInput.value.trim() || SPECIES_LABELS[species]
    const owner = ownerInput.value.trim()
    onConfirm({ species, name, owner })
  }
  confirm.addEventListener('click', submit)
  nameInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') submit() })
  ownerInput.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') submit() })

  inner.append(title, cards, nameInput, ownerInput, confirm)
  root.appendChild(inner)
  container.appendChild(root)

  nameInput.focus()

  return {
    element: root,
    destroy() {
      if (root.parentNode) root.parentNode.removeChild(root)
    },
  }
}

/** --- Игровой экран --- */

function renderGame(container, { onAction, cooldowns }) {
  const root = el('div', 'tama-root')

  const stage = el('div', 'tama-stage')
  const hud = el('aside', 'tama-hud')

  // Шапка: имя, вид/уровень, монеты.
  const header = el('div', 'tama-header')
  const nameEl = el('div', 'tama-name', '')
  const metaRow = el('div', 'tama-meta')
  const subEl = el('span', 'tama-sub', '')
  const coinsEl = el('span', 'tama-coins', '🪙 0')
  metaRow.append(subEl, coinsEl)
  header.append(nameEl, metaRow)

  // Опыт.
  const xpRow = el('div', 'tama-xp')
  const xpHead = el('div', 'tama-xp-head')
  const xpLabel = el('span', 'tama-xp-label', 'Опыт')
  const xpValue = el('span', 'tama-xp-value', '0 / 20')
  const xpTrack = el('div', 'tama-xp-track')
  const xpFill = el('div', 'tama-xp-fill')
  xpHead.append(xpLabel, xpValue)
  xpTrack.appendChild(xpFill)
  xpRow.append(xpHead, xpTrack)

  // Шкалы.
  const statRows = {}
  const statsBox = el('div', 'tama-stats')
  for (const key of ['hunger', 'happiness', 'energy', 'cleanliness']) {
    const row = el('div', 'tama-stat')
    const head = el('div', 'tama-stat-head')
    const label = el('span', 'tama-stat-label', STAT_LABELS[key])
    const value = el('span', 'tama-stat-value', '0')
    head.append(label, value)

    const track = el('div', 'tama-stat-track')
    const fill = el('div', 'tama-stat-fill')
    fill.style.background = STAT_COLORS[key]
    track.appendChild(fill)

    row.append(head, track)
    statsBox.appendChild(row)
    statRows[key] = { value, fill }
  }

  // Кнопки.
  const buttons = {}
  const actionsBox = el('div', 'tama-actions')
  for (const id of ACTION_IDS) {
    const btn = el('button', 'tama-btn', id === 'sleep' ? 'Спать' : buttonLabel(id))
    btn.type = 'button'
    btn.dataset.action = id
    btn.addEventListener('click', () => {
      const bucket = cooldownKey(id)
      if (cooldowns && cooldowns.remaining(bucket) > 0) return
      const actionId = id === 'sleep' ? (lastSleeping ? 'wake' : 'sleep') : id
      onAction(actionId)
    })
    buttons[id] = btn
    actionsBox.appendChild(btn)
  }

  hud.append(header, xpRow, statsBox, actionsBox)
  root.append(stage, hud)
  container.appendChild(root)

  let lastSleeping = false

  function buttonLabel(id) {
    return { feed: 'Покормить', play: 'Поиграть', sleep: 'Спать', wash: 'Помыть' }[id]
  }

  /**
   * Обновляет HUD.
   * @param {object} view
   * @param {string} view.name
   * @param {string} view.species
   * @param {number} view.level
   * @param {number} view.xp
   * @param {number} view.coins
   * @param {object} view.stats { hunger, happiness, energy, cleanliness }
   * @param {boolean} view.sleeping
   */
  function update(view) {
    nameEl.textContent = view.name || SPECIES_LABELS[view.species] || ''
    subEl.textContent = `${SPECIES_EMOJI[view.species] || ''} ${SPECIES_LABELS[view.species] || view.species} · ур. ${view.level || 1}`.trim()
    coinsEl.textContent = `🪙 ${Math.max(0, Math.round(Number(view.coins) || 0))}`

    const level = Math.max(1, Math.floor(Number(view.level) || 1))
    const need = xpToNext(level)
    const xp = Math.max(0, Number(view.xp) || 0)
    xpValue.textContent = `${xp} / ${need}`
    xpFill.style.width = `${Math.min(100, (xp / need) * 100)}%`

    for (const key of Object.keys(statRows)) {
      const value = Math.round(Number(view.stats?.[key]) || 0)
      statRows[key].value.textContent = String(value)
      statRows[key].fill.style.width = `${clamp01(value)}%`
    }

    lastSleeping = !!view.sleeping
    buttons.sleep.textContent = lastSleeping ? 'Проснуться' : 'Спать'

    for (const id of ACTION_IDS) {
      const remaining = cooldowns ? cooldowns.remaining(cooldownKey(id)) : 0
      buttons[id].disabled = remaining > 0
    }
  }

  function clamp01(v) {
    return Math.max(0, Math.min(100, v))
  }

  // --- HTML-пузырь с репликой (проекция позиции приходит из main.js) ---
  const bubble = el('div', 'tama-bubble')
  bubble.style.display = 'none'
  stage.appendChild(bubble)
  let bubbleTimer = 0

  function say(text, duration = 2600) {
    if (!text) return
    bubble.textContent = text
    bubble.style.display = 'block'
    clearTimeout(bubbleTimer)
    bubbleTimer = setTimeout(() => { bubble.style.display = 'none' }, duration)
  }

  function setBubblePosition(pos) {
    if (!pos) return
    if (pos.visible === false) {
      bubble.style.display = 'none'
      return
    }
    bubble.style.left = `${pos.x}px`
    bubble.style.top = `${pos.y}px`
  }

  function hideBubble() {
    clearTimeout(bubbleTimer)
    bubble.style.display = 'none'
  }

  // --- Тост (например, «Питомец вырос!») ---
  const toastEl = el('div', 'tama-toast')
  root.appendChild(toastEl)
  let toastTimer = 0
  function toast(message, duration = 2400) {
    toastEl.textContent = message
    toastEl.classList.add('is-visible')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), duration)
  }

  return {
    stage,
    root,
    update,
    say,
    toast,
    setBubblePosition,
    hideBubble,
    destroy() {
      clearTimeout(bubbleTimer)
      clearTimeout(toastTimer)
      if (root.parentNode) root.parentNode.removeChild(root)
    },
  }
}

/** --- Хелперы --- */

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

let stylesInjected = false
function injectStyles() {
  if (stylesInjected || typeof document === 'undefined') return
  if (document.getElementById('tama-styles')) {
    stylesInjected = true
    return
  }
  const css = `
.tama-root{
  position:absolute; inset:0; display:flex; flex-direction:row;
  overflow:hidden; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
  color:var(--dsw-alias-label-primary,#e8eaed);
  background:var(--dsw-alias-bg-base,#12151a);
}
.tama-stage{ flex:1 1 auto; position:relative; min-width:0; min-height:0; overflow:hidden; }
.tama-stage canvas{ display:block; }

.tama-hud{
  flex:0 0 264px; display:flex; flex-direction:column; gap:14px;
  padding:16px; box-sizing:border-box; overflow-y:auto;
  background:var(--dsw-alias-bg-layer-1,rgba(24,28,34,.94));
  border-left:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.08));
}
.tama-header{ display:flex; flex-direction:column; gap:6px; }
.tama-name{ font-size:18px; font-weight:650; letter-spacing:.1px; }
.tama-meta{ display:flex; align-items:center; justify-content:space-between; gap:8px; }
.tama-sub{ font-size:13px; color:var(--dsw-alias-label-secondary,#9aa0a6); }
.tama-coins{ font-size:13px; font-weight:700; color:#ffd76a; }

.tama-xp{ display:flex; flex-direction:column; gap:4px; }
.tama-xp-head{ display:flex; justify-content:space-between; font-size:12px; color:var(--dsw-alias-label-secondary,#9aa0a6); }
.tama-xp-track{ height:5px; border-radius:4px; overflow:hidden; background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.07)); }
.tama-xp-fill{ height:100%; width:0; border-radius:4px; background:#c58af9; transition:width .25s ease; }

.tama-stats{ display:flex; flex-direction:column; gap:10px; }
.tama-stat{ display:flex; flex-direction:column; gap:4px; }
.tama-stat-head{ display:flex; justify-content:space-between; font-size:12.5px; }
.tama-stat-label{ color:var(--dsw-alias-label-secondary,#c2c7cd); }
.tama-stat-value{ font-variant-numeric:tabular-nums; font-weight:600; }
.tama-stat-track{ height:8px; border-radius:6px; overflow:hidden; background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06)); }
.tama-stat-fill{ height:100%; width:0; border-radius:6px; transition:width .25s ease; }

.tama-actions{ display:flex; flex-direction:column; gap:8px; margin-top:2px; }
.tama-btn{
  padding:9px 12px; border-radius:8px; cursor:pointer; font-size:13.5px; font-weight:600;
  color:var(--dsw-alias-label-primary,#f2f4f7);
  background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.07));
  border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.1));
  transition:opacity .12s ease, background .12s ease;
}
.tama-btn:hover:not(:disabled){ background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.12)); }
.tama-btn:disabled{ opacity:.45; cursor:default; }

/* Пузырь-реплика над головой: позиционируется через camera.project, не ловит клики. */
.tama-bubble{
  position:absolute; transform:translate(-50%,-115%); pointer-events:none; z-index:5;
  padding:6px 12px; border-radius:14px; font-size:13px; line-height:1.35; font-weight:600;
  white-space:nowrap; color:#fff; background:rgba(30,34,40,.92);
  border:1px solid rgba(255,255,255,.14); box-shadow:0 4px 16px rgba(0,0,0,.28);
}

/* Тост: короткое уведомление по центру сверху, поверх на миг. */
.tama-toast{
  position:absolute; left:50%; top:16px; transform:translate(-50%,-12px);
  opacity:0; transition:opacity .2s ease, transform .2s ease; pointer-events:none; z-index:10;
  padding:9px 18px; border-radius:10px; font-size:14px; font-weight:700;
  color:#fff; background:linear-gradient(135deg,#6ec36a,#4cae4c);
  box-shadow:0 6px 20px rgba(0,0,0,.3);
}
.tama-toast.is-visible{ opacity:1; transform:translate(-50%,0); }

/* Экран выбора: занимает весь контейнер (сцены ещё нет). */
.tama-select{
  position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
  padding:24px; box-sizing:border-box; overflow:auto;
  background:radial-gradient(120% 120% at 50% 0%, rgba(130,180,110,.16), transparent 60%),
    var(--dsw-alias-bg-base,#12151a);
}
.tama-select-inner{
  width:min(420px,100%); display:flex; flex-direction:column; gap:18px;
  padding:24px; border-radius:14px; box-sizing:border-box;
  background:var(--dsw-alias-bg-layer-1,rgba(24,28,34,.96));
  border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.09));
}
.tama-select-title{ margin:0; font-size:20px; font-weight:700; text-align:center; }
.tama-cards{ display:flex; gap:12px; }
.tama-card{
  flex:1 1 0; display:flex; flex-direction:column; align-items:center; gap:8px;
  padding:22px 10px; border-radius:12px; cursor:pointer; font-size:15px; font-weight:600;
  color:var(--dsw-alias-label-primary,#f2f4f7);
  background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.05));
  border:2px solid var(--dsw-alias-border-l1,rgba(255,255,255,.1));
  transition:border-color .12s ease, background .12s ease;
}
.tama-card .tama-emoji{ font-size:44px; line-height:1; }
.tama-card.is-selected{
  border-color:var(--dsw-alias-brand-primary,#4c9ee0);
  background:var(--dsw-alias-bg-layer-2,rgba(76,158,224,.16));
}
.tama-name{
  padding:10px 12px; border-radius:8px; font-size:14px;
  color:var(--dsw-alias-label-primary,#f2f4f7);
  background:var(--dsw-alias-bg-layer-2,rgba(255,255,255,.06));
  border:1px solid var(--dsw-alias-border-l1,rgba(255,255,255,.12));
  outline:none;
}
.tama-name:focus{ border-color:var(--dsw-alias-brand-primary,#4c9ee0); }
.tama-confirm{
  padding:11px 12px; border-radius:9px; cursor:pointer; font-size:14.5px; font-weight:700;
  color:#fff; background:var(--dsw-alias-brand-primary,#4c9ee0); border:0;
}
.tama-confirm:hover{ filter:brightness(1.06); }
`
  const style = document.createElement('style')
  style.id = 'tama-styles'
  style.textContent = css
  document.head.appendChild(style)
  stylesInjected = true
}