// Règles du jeu : fonctions pures. Les deux téléphones calculent le même résultat
// à partir des mêmes données, il n'y a donc pas de « score du serveur » à croire.

export type Mode = 'duel' | 'coop' | 'time'
/** i : identifiant unique, n : répétitions, t : heure commune (ms), o : série caméra en cours */
export type Serie = { i: number; n: number; t: number; o?: 1 }
/** Écrit et signé uniquement par son joueur. */
export type Doc = {
  v: number; round: number; name: string; color: string; ready: boolean
  sets: Serie[]; paused: number | null; quit: number | null; rematch: boolean
}
/** Écrit et signé uniquement par le créateur de la partie. */
export type Room = {
  v: number; host: string; guest: string | null; prev: string | null
  goal: number; mode: Mode; dur: number; round: number; startAt: number | null; wins: Record<string, number>
}

export const COLORS: Record<string, string> = { red: '#ff2b45', blue: '#2e86ff', lime: '#b6f000', orange: '#ff8a00' }
export const LEVELS = [['Rookie', 50], ['Athlete', 100], ['Beast', 200], ['Legend', 300], ['Insane', 500]] as const
export const REACTIONS = ['🔥', '💀', '💪', '😂', '👑', '🥱', 'T’es où ?', 'Trop facile.', 'Je te rattrape.', 'Encore vivant ?', 'Respect.']
/** Time Attack : délai pour saisir la série terminée au gong. */
export const GRACE = 15_000

const BADGES = ['WARM UP', 'LOCKED IN', 'HALFWAY', 'BEAST MODE', 'FINAL STRETCH', 'LEGEND']
/** Six paliers proportionnels ; pour 300 : 50, 100, 150, 200, 250, 300. */
export const milestones = (goal: number) => BADGES.map((label, k) => ({ label, at: Math.ceil((goal * (k + 1)) / 6) }))

export const total = (d: Doc | null) => d?.sets.reduce((s, x) => s + x.n, 0) ?? 0
export const best = (d: Doc | null) => d?.sets.reduce((m, x) => Math.max(m, x.n), 0) ?? 0

export const blank = (d: Doc, round: number): Doc =>
  ({ ...d, round, ready: false, sets: [], paused: null, quit: null, rematch: false })
/** Un document d'une manche précédente ne compte pas dans la manche en cours. */
export const inRound = (d: Doc | null, room: Room | null) => (d && room && d.round !== room.round ? blank(d, room.round) : d)

/** Heure à laquelle le cumul atteint l'objectif, ou null. */
export function reachedAt(sets: Serie[], goal: number): number | null {
  let sum = 0
  for (const s of [...sets].sort((a, b) => a.t - b.t)) if ((sum += s.n) >= goal) return s.t
  return null
}

export type Result = { phase: 'lobby' | 'countdown' | 'live' | 'done'; winner: 'a' | 'b' | 'draw' | 'both' | 'none' | null; endAt: number | null; byQuit: boolean }

/** a = créateur, b = invité (ordre fixe : même résultat sur les deux téléphones). */
export function judge(room: Room, a: Doc | null, b: Doc | null, now: number): Result {
  const r = (phase: Result['phase'], winner: Result['winner'] = null, endAt: number | null = null, byQuit = false) => ({ phase, winner, endAt, byQuit })
  if (!room.startAt || !a || !b) return r('lobby')
  if (now < room.startAt) return r('countdown')

  if (room.mode === 'coop') {
    const t = reachedAt([...a.sets, ...b.sets], room.goal)
    if (t) return r('done', 'both', t)
    return a.quit && b.quit ? r('done', 'none', Math.max(a.quit, b.quit), true) : r('live')
  }

  const bell = room.mode === 'time' ? room.startAt + room.dur * 1000 : Infinity
  const ends: { t: number; w: 'a' | 'b'; q: boolean }[] = []
  if (a.quit && a.quit < bell) ends.push({ t: a.quit, w: 'b', q: true })
  if (b.quit && b.quit < bell) ends.push({ t: b.quit, w: 'a', q: true })
  if (room.mode === 'duel') {
    const ta = reachedAt(a.sets, room.goal), tb = reachedAt(b.sets, room.goal)
    if (ta && ta === tb && ends.every(e => e.t >= ta)) return r('done', 'draw', ta)
    if (ta) ends.push({ t: ta, w: 'a', q: false })
    if (tb) ends.push({ t: tb, w: 'b', q: false })
  }
  const first = ends.sort((x, y) => x.t - y.t)[0]
  if (first) return r('done', first.w, first.t, first.q)
  if (now >= bell + GRACE) {
    const x = total(a), y = total(b)
    return r('done', x === y ? 'draw' : x > y ? 'a' : 'b', bell)
  }
  return r('live')
}

/** Nombre de fois où la première place a changé de main. */
export function leadChanges(a: Serie[], b: Serie[]): number {
  const all = [...a.map(s => ({ ...s, k: 1 })), ...b.map(s => ({ ...s, k: -1 }))].sort((x, y) => x.t - y.t)
  let diff = 0, lead = 0, n = 0
  for (const s of all) {
    diff += s.k * s.n
    const now = Math.sign(diff)
    if (now && now !== lead) { if (lead) n++; lead = now }
  }
  return n
}

export function stats(d: Doc | null, startAt: number) {
  const sets = d?.sets ?? [], reps = total(d)
  const gaps = sets.slice(1).map((s, k) => s.t - sets[k].t)
  const last = sets.at(-1)?.t ?? null
  return {
    reps, series: sets.length, best: best(d), last,
    avg: sets.length ? reps / sets.length : 0,
    /** temps moyen entre deux séries */
    rest: gaps.length ? gaps.reduce((x, y) => x + y, 0) / gaps.length : null,
    active: last ? last - startAt : 0,
  }
}

const int = (x: unknown, lo: number, hi: number) => typeof x === 'number' && Number.isFinite(x) && x >= lo && x <= hi
const stamp = (x: unknown) => x === null || int(x, 1, 1e14)

/** Ce qui vient du réseau n'est jamais utilisé tel quel. */
export function cleanDoc(x: any): Doc | null {
  if (!x || !int(x.v, 1, 1e9) || !int(x.round, 1, 1e6) || typeof x.name !== 'string' || !(x.color in COLORS)) return null
  if (!Array.isArray(x.sets) || x.sets.length > 2000 || !stamp(x.paused) || !stamp(x.quit)) return null
  if (!x.sets.every((s: any) => s && int(s.i, 0, 1e9) && Number.isInteger(s.n) && int(s.n, 1, 1000) && int(s.t, 1, 1e14))) return null
  return {
    v: x.v, round: x.round, name: x.name.slice(0, 14) || '?', color: x.color, ready: !!x.ready, paused: x.paused, quit: x.quit, rematch: !!x.rematch,
    sets: x.sets.map((s: any) => (s.o ? { i: s.i, n: s.n, t: s.t, o: 1 } : { i: s.i, n: s.n, t: s.t })),
  }
}
export function cleanRoom(x: any): Room | null {
  if (!x || !int(x.v, 1, 1e9) || !int(x.goal, 1, 100000) || !['duel', 'coop', 'time'].includes(x.mode) || !int(x.dur, 0, 86400)) return null
  if (!int(x.round, 1, 1e6) || !stamp(x.startAt) || typeof x.host !== 'string' || !x.wins || typeof x.wins !== 'object') return null
  return x
}
