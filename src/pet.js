import * as THREE from 'three'
import { loadPetModel } from './modelLoader.js'

const COLORS = { cat: 0xe9a86d, fox: 0xd87945, bunny: 0xd9c9b9, rabbit: 0xd9c9b9, owl: 0x9b765d, bear: 0x9a735e }
const roleFallbacks = {
  idle: ['idle_alt', 'sitting_idle'], eat: ['sitting_eating'], run: ['jump', 'fly'],
  sleep: ['sitting_idle', 'sit'], wash: ['sit', 'sitting_idle'], call: ['wave'],
}

export async function createPet(species = 'cat') {
  if (species && typeof species === 'object') species = species.species || 'cat'
  const group = new THREE.Group()
  group.name = `pet-${species}`
  const loaded = await loadPetModel(species).catch(() => null)
  let model
  let mixer = null
  const actions = new Map()
  if (loaded?.scene) {
    model = loaded.scene
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    if (size.y > 0) model.scale.multiplyScalar(1.15 / size.y)
    model.updateMatrixWorld(true)
    const normalized = new THREE.Box3().setFromObject(model)
    const center = normalized.getCenter(new THREE.Vector3())
    model.position.x -= center.x
    model.position.z -= center.z
    model.position.y -= normalized.min.y
    model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true } })
    if (loaded.animations?.length) {
      mixer = new THREE.AnimationMixer(model)
      loaded.animations.forEach(c => actions.set(c.name.toLowerCase(), mixer.clipAction(c)))
    }
  } else {
    model = new THREE.Group()
    const fur = new THREE.MeshStandardMaterial({ color: COLORS[species] || COLORS.cat, roughness: .8 })
    const dark = new THREE.MeshStandardMaterial({ color: 0x402c2a, roughness: .65 })
    const cream = new THREE.MeshStandardMaterial({ color: 0xffe8c6, roughness: .8 })
    const sphere = (name, mat, pos, scale) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 16), mat); m.name = name; m.position.set(...pos); m.scale.set(...scale); m.castShadow = true; m.receiveShadow = true; model.add(m); return m }
    sphere('body', fur, [0,.58,0], [.47,.56,.37]); sphere('belly', cream, [0,.5,.315], [.29,.36,.09]);
    sphere('head', fur, [0,1.33,0], [.48,.43,.4]); sphere('muzzle', cream, [0,1.2,.35], [.23,.14,.12]);
    for (const x of [-.29,.29]) {
      const eyeX = x * .58
      sphere('eye',dark,[eyeX,1.38,.35],[.045,.06,.035])
      sphere('paw',fur,[x*.85,.14,.04],[.15,.2,.16])
      if (species === 'fox' || species === 'cat' || species === 'bunny' || species === 'rabbit') {
        const ear = sphere('ear', fur,[x,1.68,0],[species === 'fox' ? .14 : .16,species === 'bunny' || species === 'rabbit' ? .42 : .28,.13])
        if (species === 'fox') { ear.rotation.z = -x * .5; sphere('ear-inner',cream,[x,1.68,.105],[.07,.16,.035]) }
        if (species === 'bunny' || species === 'rabbit') ear.rotation.z = -x * .2
      }
    }
    sphere('nose',dark,[0,1.25,.46],[.045,.035,.035]);
    if (species === 'fox') {
      const tail = sphere('tail',fur,[0,.48,-.48],[.23,.25,.55]); tail.rotation.x = -.5
      sphere('tail-tip',cream,[0,.6,-.9],[.18,.18,.2])
      sphere('cheek',cream,[0,1.12,.37],[.27,.14,.11])
    } else if (species === 'owl') {
      for (const x of [-.25,.25]) {
        sphere('owl-eye-patch',cream,[x,1.38,.3],[.19,.2,.11])
        sphere('owl-pupil',dark,[x,1.39,.395],[.07,.085,.045])
        const wing = sphere('wing',fur,[x*.95,.65,-.02],[.18,.35,.12]); wing.rotation.z = -x * .55
      }
      sphere('beak',new THREE.MeshStandardMaterial({ color: 0xe5a840 }),[0,1.22,.43],[.09,.12,.09])
      for (const x of [-.2,.2]) sphere('tuft',fur,[x,1.73,0],[.1,.18,.1])
      sphere('owl-belly',cream,[0,.58,.32],[.3,.36,.1])
    } else if (species === 'cat') {
      const tail = sphere('tail',fur,[0,.62,-.48],[.13,.3,.15]); tail.rotation.x = -.35
      for (const x of [-.25,.25]) sphere('whisker',cream,[x,1.2,.45],[.14,.018,.018])
    } else {
      const tail = sphere('tail',fur,[0,.42,-.38],[.16,.18,.2])
    }
  }
  group.add(model)
  let look = 0, scale = 1, elapsed = 0, action = null, role = 'idle', roleUntil = Infinity
  const box = new THREE.Box3().setFromObject(group)
  const hitSphere = new THREE.Sphere(); box.getBoundingSphere(hitSphere); hitSphere.radius = Math.max(hitSphere.radius, .9)
  const baseHitRadius = hitSphere.radius
  function play(nextRole, seconds) {
    role = String(nextRole || 'idle').toLowerCase()
    const names = [role, ...(roleFallbacks[role] ?? []), 'idle']
    const next = names.map(name => actions.get(name)).find(Boolean) ?? actions.values().next().value
    roleUntil = seconds ? elapsed + Math.max(seconds, role === 'jump' ? (next?.getClip().duration ?? 0) : 0) : Infinity
    if (!next || next === action) return
    next.reset().setLoop(THREE.LoopRepeat, Infinity).play()
    if (action) next.crossFadeFrom(action, 0.25, false)
    action = next
  }
  play('idle')
  return { object: group, update(dt,time) {
    elapsed += dt
    mixer?.update(dt)
    if (elapsed >= roleUntil) play('idle')
    group.rotation.y += (look - group.rotation.y) * (1 - Math.exp(-dt * 5))
    if (!mixer) {
      const excited = role === 'happy' || role === 'play' || role === 'jump'
      const bounce = excited ? Math.abs(Math.sin(elapsed * 8)) * .22 : Math.sin(elapsed * 2.4) * .035
      model.position.y = bounce
      model.scale.y = 1 + (excited ? Math.sin(elapsed * 8) * .05 : Math.sin(elapsed * 2.4) * .018)
      model.rotation.z = excited ? Math.sin(elapsed * 8) * .06 : 0
      const tail = model.getObjectByName('tail')
      if (tail) tail.rotation.x = -.35 + Math.sin(elapsed * 2.7) * .25
      const wings = model.children.filter(child => child.name === 'wing')
      wings.forEach((wing, i) => { wing.rotation.z = (i ? -1 : 1) * (.3 + Math.sin(elapsed * 3) * .12) })
    }
  }, play, look(x) { look = THREE.MathUtils.clamp(x, -1, 1) * THREE.MathUtils.degToRad(25) }, hit(raycaster) {
    group.updateMatrixWorld(true)
    if (raycaster?.intersectObject(model, true)?.length) return true
    hitSphere.center.copy(box.getCenter(new THREE.Vector3())).applyMatrix4(group.matrixWorld)
    hitSphere.radius = baseHitRadius * scale
    return !!raycaster?.ray?.intersectsSphere(hitSphere)
  }, speechPosition() { return group.localToWorld(new THREE.Vector3(0, box.max.y + 0.15, 0)) }, setScale(v) { if (Number.isFinite(v)&&v>0) { scale=v; group.scale.setScalar(v) } }, dispose() { mixer?.stopAllAction(); group.traverse(o => { o.geometry?.dispose(); const mats=Array.isArray(o.material)?o.material:[o.material]; mats.forEach(m=>m?.dispose()) }); group.removeFromParent() } }
}
