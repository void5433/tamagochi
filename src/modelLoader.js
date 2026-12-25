import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const models = {
  cat: 'animal_cat.glb',
  fox: 'animal_fox.glb',
  owl: 'animal_owl.glb',
  rabbit: 'rabbit.glb',
}

export async function loadPetModel(species) {
  const file = Object.hasOwn(models, species) ? models[species] : null
  if (!file) return null

  const local = new URL('../assets/models/' + file, import.meta.url)
  const sources = [local]
  if (species === 'cat' || species === 'fox' || species === 'owl') {
    sources.push(new URL(file, 'https://raw.githubusercontent.com/Vuena/free-low-poly-animals-cc0/main/GLB/'))
  } else {
    sources.push(new URL('https://raw.githubusercontent.com/markhitchk/critter-extraction/73486c508cd9297404eefeeeeb62b801eaa8296c/prerelease/assets/models/third_party/quaternius/sushi-restaurant/characters/rabbit.glb'))
  }

  const draco = new DRACOLoader()
  draco.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/')
  const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
  try {
    for (const source of sources) {
      try {
        const response = await fetch(source, { signal: AbortSignal.timeout(4500) })
        if (!response.ok) continue
        const gltf = await loader.parseAsync(await response.arrayBuffer(), new URL('.', source).href)
        console.info(`[Питомец: ${species}] Анимации`, gltf.animations.map(clip => clip.name))
        return gltf
      } catch {
        // Continue through the local and upstream candidates.
      }
    }
    console.warn(`[Питомец: ${species}] GLB недоступен, использую процедурную модель.`)
    return null
  } finally {
    draco.dispose()
  }
}
