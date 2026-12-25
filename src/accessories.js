import * as THREE from 'three'

function mesh(parent, geometry, color, x = 0, y = 0, z = 0) {
  const piece = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.72 }))
  piece.position.set(x, y, z)
  piece.castShadow = true
  parent.add(piece)
  return piece
}

function bow(group) {
  for (const side of [-1, 1]) {
    const loop = mesh(group, new THREE.SphereGeometry(0.13, 14, 10), 0xe07899, side * 0.115)
    loop.scale.set(1, 0.66, 0.48)
    loop.rotation.z = side * 0.42
  }
  mesh(group, new THREE.SphereGeometry(0.066, 14, 10), 0xa83f69, 0, 0, 0.035)
}

function hat(group) {
  mesh(group, new THREE.CylinderGeometry(0.25, 0.28, 0.054, 24), 0x798aab)
  mesh(group, new THREE.CylinderGeometry(0.145, 0.18, 0.22, 24), 0x798aab, 0, 0.125)
  mesh(group, new THREE.CylinderGeometry(0.18, 0.19, 0.044, 24), 0xf8cd89, 0, 0.047)
  group.rotation.z = -0.16
}

function scarf(group) {
  const collar = mesh(group, new THREE.TorusGeometry(0.29, 0.056, 10, 32), 0xd76255)
  collar.rotation.x = Math.PI / 2
  collar.scale.y = 0.79
  const tail = mesh(group, new THREE.BoxGeometry(0.12, 0.23, 0.07), 0xef8272, 0.16, -0.13, 0.22)
  tail.rotation.z = 0.28
  mesh(group, new THREE.SphereGeometry(0.07, 14, 10), 0xc6524e, 0.17, 0, 0.22)
}

const builders = { bow, hat, scarf }
const accessories = new WeakMap()

export function equipAccessories(pet, equipped = []) {
  const target = pet?.object ? pet : null
  const parent = pet?.accessoryRoot ?? pet?.object ?? pet
  if (!parent) return
  const requested = new Set(equipped)
  const key = target ?? parent
  const current = accessories.get(key) ?? new Map()
  accessories.set(key, current)

  for (const [id, group] of current) {
    if (requested.has(id)) continue
    group.traverse(part => {
      part.geometry?.dispose()
      part.material?.dispose()
    })
    group.removeFromParent()
    current.delete(id)
  }

  for (const id of requested) {
    if (!Object.hasOwn(builders, id) || current.has(id)) continue
    const group = new THREE.Group()
    group.position.copy(target?.accessoryAnchors?.[id] ?? new THREE.Vector3())
    builders[id](group)
    parent.add(group)
    current.set(id, group)
  }
}
