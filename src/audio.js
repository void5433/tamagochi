let context

const sounds = {
  pet: ['sine', 85, 65, 0.22], feed: ['triangle', 400, 130, 0.16],
  wash: ['sine', 220, 640, 0.2], levelup: ['sine', 460, 1100, 0.35],
  hit: ['triangle', 640, 240, 0.12], play: ['sine', 330, 530, 0.16],
  sleep: ['sine', 155, 88, 0.24], wake: ['sine', 180, 340, 0.16],
}

export function playSound(id) {
  const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext
  if (!Audio || !sounds[id]) return
  try {
    context ??= new Audio()
    if (context.state === 'suspended') void context.resume().catch(() => {})
    const [type, start, end, duration] = sounds[id]
    const time = context.currentTime
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(start, time)
    oscillator.frequency.exponentialRampToValueAtTime(end, time + duration)
    gain.gain.setValueAtTime(0.001, time)
    gain.gain.exponentialRampToValueAtTime(0.065, time + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(time)
    oscillator.stop(time + duration)
  } catch (error) {
    console.warn('Звук недоступен', error)
  }
}
