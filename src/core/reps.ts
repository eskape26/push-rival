// Compteur de pompes à partir des points du corps (MediaPipe Pose, 33 points).
// Signal : hauteur de l'épaule au-dessus de la main, comparée à sa valeur bras tendus.
// Il vaut de face comme de profil, alors que l'angle du coude est écrasé par la perspective.
export type Pt = { x: number; y: number; z?: number; visibility?: number }

const SIDES = [[11, 13, 15], [12, 14, 16]] as const // épaule, coude, poignet
const DOWN = 0.62, UP = 0.85, MIN_MS = 500, WINDOW = 6000
// Bien visible pour démarrer ; ensuite on tolère un bras à moitié caché et de courts trous.
const SEEN = 0.55, KEEP = 0.35, GAP = 800

export type RepState = { ok: boolean; hint: string; height: number; counted: boolean }

/** pts : points dans l'image (0..1, y vers le bas) ; t en ms. */
export function makeCounter() {
  let side = -1, smooth: number | null = null, down = false, lastRep = -1e9
  let lastOk = -1e9, last: RepState | null = null
  let past: { t: number; h: number }[] = [], top: { s: number; w: number; h: number } | null = null
  const reset = () => { side = -1; smooth = null; down = false; past = []; top = null; last = null }
  return (pts: Pt[] | undefined, t: number): RepState => {
    const lost = (hint: string): RepState => {
      if (last && t - lastOk < GAP) return { ...last, counted: false }
      reset(); return { ok: false, hint, height: 0, counted: false }
    }
    if (!pts?.length) return lost('Place-toi dans le cadre')
    const vis = SIDES.map(s => Math.min(...s.map(i => pts[i].visibility ?? 0)))
    // On garde le même bras tant qu'il reste visible.
    const hidden = 'Épaules, coudes et mains doivent être visibles'
    if (side >= 0 && vis[side] < KEEP) { const r = lost(hidden); if (side >= 0) return r }
    if (side < 0) {
      const k = vis[0] > vis[1] ? 0 : 1
      if (vis[k] < SEEN) return lost(hidden)
      side = k
    }
    lastOk = t

    const [s, , w] = SIDES[side], sy = pts[s].y, wy = pts[w].y
    smooth = smooth === null ? wy - sy : smooth * 0.5 + (wy - sy) * 0.5
    past = [...past.filter(p => t - p.t < WINDOW), { t, h: smooth }]
    const max = Math.max(...past.map(p => p.h))
    if (max < 0.06) return { ok: false, hint: 'Mets-toi en position, bras tendus', height: 0, counted: false }

    const r = smooth / max
    let counted = false
    if (r > UP) {
      if (down && t - lastRep > MIN_MS) { counted = true; lastRep = t }
      if (down || !top || smooth >= top.h) top = { s: sy, w: wy, h: smooth }
      down = false
    } else if (r < DOWN && top && !down) {
      // Dans une pompe, l'épaule descend et la main ne bouge pas.
      if (sy - top.s > 1.5 * Math.abs(wy - top.w)) down = true
    }
    return last = { ok: true, hint: down ? 'Remonte !' : 'Descends', height: r, counted }
  }
}
