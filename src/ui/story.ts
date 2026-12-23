import { rule } from './Home.tsx'
import { total, stats } from '../core/game.ts'
import type { Snap } from '../core/session.ts'
import { clock, tints } from './bits.tsx'

/** Carte 1080 × 1920 dessinée sur le téléphone. */
export async function story(snap: Snap, headline: string, time: string): Promise<File> {
  const room = snap.room!, me = snap.me!, opp = snap.opp!, c = tints(snap), st = room.startAt!
  await Promise.all([document.fonts.load('italic 900 100px "Barlow Condensed"'), document.fonts.load('700 40px "Barlow Condensed"')])
  const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920
  const g = cv.getContext('2d')!
  const text = (s: string, x: number, y: number, size: number, color = '#fff', align: CanvasTextAlign = 'center', heavy = true, max = 1e9) => {
    const font = (z: number) => (heavy ? `italic 900 ${z}px "Barlow Condensed"` : `700 ${z}px "Barlow Condensed"`)
    g.font = font(size); const w = g.measureText(s).width
    if (w > max) g.font = font((size * max) / w)
    g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y)
  }
  g.fillStyle = '#050507'; g.fillRect(0, 0, 1080, 1920)
  for (const [x, col] of [[0, c.mine], [1080, c.theirs]] as const) { const r = g.createRadialGradient(x, 700, 0, x, 700, 900); r.addColorStop(0, col + '66'); r.addColorStop(1, col + '00'); g.fillStyle = r; g.fillRect(0, 0, 1080, 1920) }
  text('PUSH', 520, 250, 130, '#ff2b45', 'right'); text('RIVAL', 560, 250, 130, '#2e86ff', 'left')
  text(rule(room).toUpperCase(), 540, 325, 46, '#a3a3b2', 'center', false)
  text(headline.toUpperCase(), 540, 560, 170, '#fff', 'center', true, 960)
  text(time, 540, 690, 100)
  const goal = room.mode === 'time' ? Math.max(total(me), total(opp), 1) : room.goal
  ;[[me, c.mine, 290], [opp, c.theirs, 790]].forEach(([d, col, x]: any) => {
    g.lineWidth = 34; g.lineCap = 'round'
    g.strokeStyle = col + '30'; g.beginPath(); g.arc(x, 980, 190, 0, 7); g.stroke()
    const r = Math.min(1, total(d) / goal)
    if (r) { g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 40; g.beginPath(); g.arc(x, 980, 190, -Math.PI / 2, -Math.PI / 2 + r * 2 * Math.PI); g.stroke(); g.shadowBlur = 0 }
    text(String(total(d)), x, 1040, 180, '#fff', 'center', true, 300)
    text(d.name.toUpperCase(), x, 1270, 84, '#fff', 'center', true, 440)
  })
  const a = stats(me, st), b = stats(opp, st), pause = (x: number | null) => (x === null ? '-' : clock(x))
  ;([['SÉRIES', a.series, b.series], ['MEILLEURE SÉRIE', a.best, b.best], ['ENTRE DEUX SÉRIES', pause(a.rest), pause(b.rest)]] as const).forEach(([l, x, y], i) => {
    const h = 1410 + i * 110
    text(l, 540, h, 44, '#a3a3b2', 'center', false); text(String(x), 290, h + 6, 80); text(String(y), 790, h + 6, 80)
  })
  text('ONE GOAL. TWO RIVALS.', 540, 1790, 50, '#fff', 'center', false)
  const blob = await new Promise<Blob>(ok => cv.toBlob(b => ok(b!), 'image/png'))
  return new File([blob], 'push-rival.png', { type: 'image/png' })
}
