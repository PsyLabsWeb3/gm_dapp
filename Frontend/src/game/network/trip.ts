import { restoreJourney, type Journey } from '../progress/journey.ts'
import { jungleSeed } from './presence.ts'

export const partyPreference = 'gm:kukulcan:multijugador:v1'
export const sharedKey = 'gm:kukulcan:selva-compartida:v1:' + jungleSeed

// Both worlds use the same temple and unlock. Each forest keeps its own
// coordinates. The atlas, journals and chests are already indexed by seed.
export function sharedJourney(solo: Journey, raw: string | null): Journey {
  const { jungle } = restoreJourney(raw, true)
  return { ...solo, seed: jungleSeed, jungle }
}

export function personalJourney(solo: Journey, shared: Journey): Journey {
  const { level, temple, portal } = shared
  return { ...solo, level, temple, portal }
}
