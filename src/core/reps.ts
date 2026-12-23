// Compteur de pompes à partir des points du corps (MediaPipe Pose, 33 points).
export type Pt = { x: number; y: number; z: number; visibility?: number }

const SIDES = [[11, 13, 15], [12, 14, 16]] as const // épaule, coude, poignet
const DOWN = 100, UP = 150, MIN_MS = 500, SEEN = 0.55

const angle = (a: Pt, b: Pt, c: Pt) => {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z]
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2], n = Math.hypot(...u) * Math.hypot(...v)
  return n ? (Math.acos(Math.max(-1, Math.min(1, dot / n))) * 180) / Math.PI : 180
}

export type RepState = { ok: boolean; hint: string; elbow: number; down: boolean; counted: boolean }

/** img : points dans l'image (0..1, y vers le bas) ; world : points 3D en mètres. */
export function makeCounter() {
  let smooth: number | null = null, down = false, armed = false, lastRep = -1e9
  return (img: Pt[] | undefined, world: Pt[] | undefined, t: number): RepState => {
    const lost = (hint: string): RepState => { smooth = null; down = armed = false; return { ok: false, hint, elbow: 180, down: false, counted: false } }
    if (!img?.length || !world?.length) return lost('Place-toi dans le cadre')
    const vis = (s: readonly number[]) => Math.min(...s.map(i => img[i].visibility ?? 0))
    const seen = SIDES.filter(s => vis(s) > SEEN)
    if (!seen.length) return lost('Épaules, coudes et mains doivent être visibles')
    if (!seen.every(([s, , w]) => img[w].y > img[s].y)) return lost('Mets-toi en position de pompe')
    const raw = seen.reduce((m, [s, e, w]) => m + angle(world[s], world[e], world[w]), 0) / seen.length
    smooth = smooth === null ? raw : smooth * 0.5 + raw * 0.5
    let counted = false
    // Un cycle = bras tendus, puis descente, puis bras tendus de nouveau.
    if (smooth > UP) {
      if (down && t - lastRep > MIN_MS) { counted = true; lastRep = t }
      armed = true; down = false
    } else if (smooth < DOWN && armed) down = true
    return { ok: true, hint: down ? 'Remonte !' : armed ? 'Descends' : 'Tends les bras pour commencer', elbow: smooth, down, counted }
  }
}
