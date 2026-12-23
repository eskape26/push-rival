import { store } from '../core/session.ts'

let ctx: AudioContext | null = null
let on = store.get<boolean>('sound') ?? true
export const soundOn = () => on
export const setSound = (v: boolean) => { on = v; store.set('sound', v); if (v) play('add') }
// iOS n'autorise le son qu'après un premier geste.
addEventListener('pointerdown', () => { if (typeof AudioContext === 'undefined') return; ctx ??= new AudioContext(); if (ctx.state !== 'running') ctx.resume().catch(() => {}) }, { passive: true })

type Note = [freq: number, at: number, dur: number, type?: OscillatorType, to?: number]
const TUNES = {
  add: [[520, 0, .07, 'triangle'], [780, .06, .1, 'triangle']],
  tick: [[440, 0, .12, 'square']],
  go: [[880, 0, .5, 'square'], [1320, .02, .5, 'square']],
  rep: [[660, 0, .08, 'triangle', 990]],
  over: [[300, 0, .16, 'sawtooth', 180], [220, .16, .25, 'sawtooth', 120]],
  lead: [[523, 0, .1, 'square'], [784, .1, .18, 'square']],
  badge: [[523, 0, .12, 'triangle'], [659, .1, .12, 'triangle'], [784, .2, .3, 'triangle']],
  react: [[900, 0, .06, 'sine', 1400]],
  rest: [[700, 0, .12, 'square'], [700, .2, .12, 'square'], [1050, .4, .25, 'square']],
  win: [[523, 0, .15, 'square'], [659, .15, .15, 'square'], [784, .3, .15, 'square'], [1047, .45, .6, 'square']],
  lose: [[392, 0, .25, 'triangle'], [330, .25, .25, 'triangle'], [262, .5, .5, 'triangle']],
} satisfies Record<string, Note[]>

export function play(name: keyof typeof TUNES) {
  if (!on || !ctx || ctx.state !== 'running') return
  for (const [f, at, dur, type, to] of TUNES[name] as Note[]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at
    o.type = type ?? 'sine'; o.frequency.setValueAtTime(f, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + dur)
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur)
  }
}
export const buzz = (p: number | number[]) => { try { navigator.vibrate?.(p) } catch { /* absent sur iPhone */ } }
