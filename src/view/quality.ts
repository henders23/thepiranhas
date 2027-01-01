// How good the picture is, and how it stays smooth. Each step down costs a bit of the picture and saves a laptop some work.
// Nothing here changes a shader, so moving between them in the middle of a fight doesn't stop the game.
export type Step = { name: 'high' | 'medium' | 'low'; sharp: number; samples: number; shadow: number; shadowEvery: number; air: boolean; idleEvery: number }
export const steps: Step[] = [
  { name: 'high', sharp: 1.75, samples: 4, shadow: 3072, shadowEvery: 1, air: true, idleEvery: 1 },
  { name: 'medium', sharp: 1.25, samples: 4, shadow: 2048, shadowEvery: 1, air: true, idleEvery: 1 },
  { name: 'medium', sharp: 1, samples: 2, shadow: 2048, shadowEvery: 2, air: true, idleEvery: 1 },
  { name: 'low', sharp: 0.9, samples: 0, shadow: 1024, shadowEvery: 2, air: false, idleEvery: 2 },
  { name: 'low', sharp: 0.75, samples: 0, shadow: 1024, shadowEvery: 3, air: false, idleEvery: 2 },
  { name: 'low', sharp: 0.6, samples: 0, shadow: 1024, shadowEvery: 3, air: false, idleEvery: 2 },
]
export type Choice = 'auto' | Step['name']
const store = typeof localStorage === 'undefined' ? undefined : localStorage, key = 'piranhas.graphics'
const first: Record<Step['name'], number> = { high: 0, medium: 1, low: 3 }

export class Quality {
  choice = (store?.getItem(key) as Choice | null) ?? 'auto'
  at: number
  // The best this machine's managed. Once a step's been too much for it, that step isn't tried again.
  private best = 0
  private gaps: number[] = []
  private easy = 0
  constructor() {
    const was = Number(store?.getItem(key + '.step') ?? 1)
    this.at = this.choice === 'auto' ? (steps[was] ? was : 1) : first[this.choice] ?? 1
  }
  get step() {
    return steps[this.at]
  }
  set(choice: Choice) {
    this.choice = choice
    store?.setItem(key, choice)
    this.best = this.easy = 0
    this.gaps = []
    this.at = choice === 'auto' ? 1 : first[choice]
  }
  // Told how long every full frame took. Says whether anything's changed.
  watch(gap: number) {
    // A long stop is a hidden tab or something loading, not a slow laptop.
    if (this.choice !== 'auto' || gap > 250) return false
    this.gaps.push(gap)
    if (this.gaps.length < 40) return false
    const middle = this.gaps.sort((a, b) => a - b)[20], was = this.at
    this.gaps = []
    if (middle > 25 && this.at < steps.length - 1) {
      this.at = Math.min(steps.length - 1, this.at + (middle > 50 ? 2 : 1))
      this.best = Math.max(this.best, was + 1)
      this.easy = 0
    } else if (middle < 17.6 && this.at > this.best && ++this.easy > 7) (this.at--, this.easy = 0)
    if (this.at === was) return false
    store?.setItem(key + '.step', String(this.at))
    return true
  }
}
