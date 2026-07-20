import type { Project } from './types'
import { slugify } from './parse'

export const samplePrizes = [
  'Best Beginner Hack',
  'Best Hardware Hack',
  'Best Environmental Hack',
  'Sponsor: Best Use of AI',
  'Sponsor: Best Developer Tool',
]

const names = [
  'Edge Pong', 'hand.shake', 'Reeled In', 'Cultiva', 'Downwind', 'yonder', 'Corpus',
  'veriFIRE', 'checkpoint', 'AssemblyQ', 'Teachly', 'Nimbus', 'feetball', 'Memento',
  'ReSlot', 'SunPay', 'Savepoint', 'Parasol', 'NaviNate', 'linger', 'Perform', 'Tirith',
  'Recompile', 'Iris', 'Zendai', 'EcoRoute', 'IGNIS', 'PlotTwist', 'Loop-Whole', 'auri',
  'Pomme', 'Buzzkill', 'TinyVitals', 'CaneOS', 'OpenCrawl', 'RapidGlass', 'ThirdEye',
  'StudyBunny', 'Clyma', 'maoBi', 'Ensemble', 'split', 'Constant.', 'Waypoints', 'Museic',
  'BatHat', 'Fairbnb', 'Interiorin', 'Hayward', 'Praxis', 'EcoBloom', 'DreadDirector',
  'Archie', 'Earshot', 'Nabla', 'Forge', 'PRemory', 'TraceLoop', 'Chudvis', 'MurMur',
]

/** Deterministic pseudo-random opt-ins so the sample is stable across loads. */
export function sampleProjects(): Project[] {
  return names.map((title, i) => {
    const optIns: string[] = []
    samplePrizes.forEach((prize, j) => {
      if ((i * 7 + j * 13) % (j + 3) === 0) optIns.push(prize)
    })
    return {
      id: slugify(title),
      title,
      url: `https://devpost.com/software/${slugify(title)}`,
      status: 'Submitted (Gallery/Visible)',
      submitted: true,
      builtWith: 'react, python',
      submitter: 'Hacker',
      optInPrizes: optIns,
    }
  })
}
