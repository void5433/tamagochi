import * as THREE from 'three'

const DURATION = 15

export function createMinigame(scene, { onHit, onFinish, onUpdate } = {}) {
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xffbe4e, roughness: 0.45, emissive: 0x613200, emissiveIntensity: 0.35 }),
  )
  const seam = new THREE.Mesh(
    new THREE.TorusGeometry(0.221, 0.018, 12, 32),
    new THREE.MeshStandardMaterial({ color: 0xfff5c9, roughness: 0.54 }),
  )
  seam.rotation.x = 0.65
  ball.add(seam)
  ball.castShadow = true
  let active = false
  let elapsed = 0
  let score = 0
  let remaining = DURATION
  let finishAt = 0
  let anchorX = 0
  let anchorZ = 0
  let waveStart = 0
  let height = 0.3
  let velocityY = 0

  function positionBall() {
    const wave = (elapsed - waveStart) * 1.8
    ball.position.set(anchorX + Math.sin(wave * 0.6) * 0.28, height, anchorZ)
    ball.updateMatrixWorld(true)
  }

  function respawn() {
    const side = anchorX > 0 ? -1 : 1
    anchorX = side * (0.73 + Math.random() * 0.82)
    anchorZ = 0.68 + Math.random() * 0.65
    height = 0.3
    velocityY = 3.4 + Math.random() * 1.1
    waveStart = elapsed
    positionBall()
  }

  function start() {
    if (active) return false
    active = true
    elapsed = score = 0
    remaining = DURATION
    finishAt = performance.now() + DURATION * 1000
    scene.add(ball)
    respawn()
    onUpdate?.(remaining, score)
    return true
  }

  function cancel() {
    active = false
    ball.removeFromParent()
  }

  function hit(raycaster) {
    if (!active || performance.now() >= finishAt || raycaster.intersectObject(ball, false).length === 0) return false
    const position = ball.getWorldPosition(new THREE.Vector3())
    score++
    respawn()
    onHit?.(score, position)
    if (active) onUpdate?.(remaining, score)
    return true
  }

  function update(dt) {
    if (!active) return
    elapsed += dt
    ball.rotation.x += dt * 2
    ball.rotation.z += dt * 1.4
    height += velocityY * dt
    velocityY -= 8.4 * dt
    if (height < 0.3) {
      height = 0.3
      velocityY = 3.35 + Math.random() * 0.35
    }
    positionBall()
    const seconds = Math.max(0, Math.ceil((finishAt - performance.now()) / 1000))
    if (seconds === remaining) return
    remaining = seconds
    if (remaining === 0) {
      const finalScore = score
      cancel()
      onUpdate?.(0, finalScore)
      onFinish?.(finalScore)
    } else {
      onUpdate?.(remaining, score)
    }
  }

  function dispose() {
    cancel()
    ball.geometry.dispose()
    ball.material.dispose()
    seam.geometry.dispose()
    seam.material.dispose()
  }

  return { get active() { return active }, start, hit, update, cancel, dispose }
}
