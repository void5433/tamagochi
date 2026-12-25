import * as THREE from 'three'

function shapeGeometry(kind) {
  const shape = new THREE.Shape()
  const steps = kind === 'heart' ? 36 : 10
  for (let i = 0; i < steps; i++) {
    const angle = i * Math.PI * 2 / steps
    const radius = i % 2 ? 0.054 : 0.12
    const x = kind === 'heart' ? 0.007 * Math.sin(angle) ** 3 * 16 : Math.sin(angle) * radius
    const y = kind === 'heart'
      ? 0.007 * (13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle))
      : Math.cos(angle) * radius
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  }
  shape.closePath()
  return new THREE.ShapeGeometry(shape)
}

export function createParticles(scene) {
  const group = new THREE.Group()
  scene.add(group)
  const particles = []
  const colors = { heart: 0xe76c91, star: 0xffc54b, bubble: 0x7fd8eb }
  const geometries = {
    heart: shapeGeometry('heart'),
    star: shapeGeometry('star'),
    bubble: new THREE.SphereGeometry(0.08, 12, 8),
  }

  function remove(index) {
    const [{ mesh }] = particles.splice(index, 1)
    mesh.removeFromParent()
    mesh.material.dispose()
  }

  function emit(kind, position) {
    if (!Object.hasOwn(colors, kind) || !position) return
    for (let i = 0; i < 7; i++) {
      if (particles.length >= 84) remove(0)
      const material = new THREE.MeshBasicMaterial({
        color: colors[kind], transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(geometries[kind], material)
      mesh.position.copy(position)
      mesh.position.x += (Math.random() - 0.5) * 0.32
      mesh.position.z += (Math.random() - 0.5) * 0.32
      mesh.rotation.set(0, (Math.random() - 0.5) * Math.PI, (Math.random() - 0.5) * 0.85)
      mesh.scale.setScalar(0.7 + Math.random() * 0.85)
      group.add(mesh)
      particles.push({
        mesh, life: 0, duration: 0.65 + Math.random() * 0.75,
        drift: (Math.random() - 0.5) * 0.8, lift: 0.45 + Math.random() * 0.52,
      })
    }
  }

  function update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const particle = particles[i]
      particle.life += dt
      if (particle.life >= particle.duration) {
        remove(i)
        continue
      }
      const { mesh, drift, lift, life, duration } = particle
      mesh.position.x += drift * dt
      mesh.position.y += lift * dt
      mesh.rotation.y += dt * 1.4
      mesh.material.opacity = (1 - life / duration) * 0.92
    }
  }

  function dispose() {
    for (let i = particles.length - 1; i >= 0; i--) remove(i)
    Object.values(geometries).forEach(geometry => geometry.dispose())
    group.removeFromParent()
  }

  return { emit, update, dispose }
}
