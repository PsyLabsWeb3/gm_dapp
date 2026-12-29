// Precomputed from the home limestone texture, including its original normal map.
import * as T from 'three'
import color from './assets/ruin-color.webp'
import normal from './assets/ruin-normal.webp'

export function ruin(anisotropy: number): T.MeshStandardMaterialParameters {
  const loader = new T.TextureLoader()
  const load = (url: string) => {
    const texture = loader.load(url)
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.anisotropy = anisotropy
    return texture
  }
  const map = load(color)
  map.colorSpace = T.SRGBColorSpace
  return { map, normalMap: load(normal), roughness: 1 }
}
