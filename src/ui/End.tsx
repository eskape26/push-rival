import confetti from 'canvas-confetti'
import { motion } from 'framer-motion'
import { useEffect, useState } from 'react'
import { type Doc, leadChanges, stats, total } from '../core/game.ts'
import { type Session, type Snap } from '../core/session.ts'
import { Big, clock, Logo, Net, reps, tints } from './bits.tsx'
import { History, Table } from './Duel.tsx'
import { buzz, play } from './fx.ts'
import { story } from './story.ts'

function Chart({ me, opp, colors, start, end, goal }: { me: Doc; opp: Doc; colors: [string, string]; start: number; end: number; goal: number | null }) {
  const [at, setAt] = useState<number | null>(null)
  const W = 350, H = 190, L = 34, R = 12, T = 14, B = 24
  const span = Math.max(1000, end - start), top = Math.max(goal ?? 0, total(me), total(opp), 1)
  const x = (t: number) => L + ((t - start) / span) * (W - L - R), y = (n: number) => H - B - (n / top) * (H - T - B)
  const upTo = (d: Doc, t: number) => d.sets.reduce((s, q) => (q.t <= t ? s + q.n : s), 0)
  const path = (d: Doc) => { let p = `M${x(start)},${y(0)}`, sum = 0; for (const q of d.sets) { p += `H${x(q.t).toFixed(1)}`; sum += q.n; p += `V${y(sum).toFixed(1)}` } return p + `H${x(end)}` }
  const move = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(Math.min(end, Math.max(start, start + (((e.clientX - r.left) / r.width) * W - L) / (W - L - R) * span))) }
  const two = [[me, colors[0]], [opp, colors[1]]] as const
  return (
    <figure className="mx-5 mt-6 rounded-2xl bg-card p-3">
      <figcaption className="flex items-baseline justify-between gap-2 px-1 text-sm">
        <span className="flex min-w-0 gap-3">{two.map(([d, c], i) => <span key={i} className="truncate"><i className="mr-1.5 inline-block h-0.5 w-4 align-middle" style={{ background: c }} />{d.name}{at !== null && <b> {upTo(d, at)}</b>}</span>)}</span>
        <span className="shrink-0 text-mute">{at === null ? 'Pompes cumulées' : clock(at - start)}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full touch-pan-y" role="img" aria-label={`Évolution : ${me.name} ${total(me)}, ${opp.name} ${total(opp)}`} onPointerDown={move} onPointerMove={move} onPointerLeave={() => setAt(null)}>
        {[0, .5, 1].map(k => <g key={k}><line x1={L} x2={W - R} y1={y(top * k)} y2={y(top * k)} stroke="#2a2a34" /><text x={L - 6} y={y(top * k) + 4} textAnchor="end" fontSize="11" fill="#a3a3b2">{Math.round(top * k)}</text></g>)}
        {[0, .5, 1].map(k => <text key={k} x={x(start + span * k)} y={H - 6} textAnchor={k === 0 ? 'start' : k === 1 ? 'end' : 'middle'} fontSize="11" fill="#a3a3b2">{clock(span * k)}</text>)}
        {two.map(([d, c], i) => <motion.path key={i} d={path(d)} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, delay: .4 }} />)}
        {at !== null && <><line x1={x(at)} x2={x(at)} y1={T} y2={H - B} stroke="#a3a3b2" />{two.map(([d, c], i) => <circle key={i} cx={x(at)} cy={y(upTo(d, at))} r="4.5" fill={c} stroke="#111116" strokeWidth="2" />)}</>}
      </svg>
    </figure>
  )
}

export function End({ s, snap, resume, home }: { s: Session; snap: Snap; resume: () => void; home: () => void }) {
  const room = snap.room!, me = snap.me!, opp = snap.opp!, c = tints(snap), { winner, endAt, byQuit } = snap.result
  const mine = snap.isHost ? 'a' : 'b', won = winner === mine || winner === 'both', tie = winner === 'draw'
  const start = room.startAt!, end = endAt!, last = Math.max(end, ...me.sets.map(x => x.t), ...opp.sets.map(x => x.t))
  const a = stats(me, start), b = stats(opp, start), coop = room.mode === 'coop'
  const title = winner === 'both' ? 'Objectif atteint' : winner === 'none' ? 'Défi arrêté' : tie ? 'Égalité' : won ? 'Victoire' : `${opp.name} gagne`
  const champ = won ? c.mine : tie ? '#fff' : c.theirs
  const [msg, setMsg] = useState('')

  useEffect(() => {
    play(won || tie ? 'win' : 'lose'); buzz(won ? [80, 60, 80, 60, 200] : 120)
    if (!won && !tie) return
    const shoot = (x: number, angle: number) => confetti({ particleCount: 70, spread: 65, startVelocity: 55, angle, origin: { x, y: .75 }, colors: [c.mine, c.theirs, '#fff'], disableForReducedMotion: true })
    const t = [0, 500, 1100].map(d => setTimeout(() => { shoot(0, 60); shoot(1, 120) }, d))
    return () => t.forEach(clearTimeout)
  }, [winner])

  const card = async (share: boolean) => {
    const f = await story(snap, coop || tie ? title : `${won ? me.name : opp.name} gagne`, clock(end - start))
    if (share && navigator.canShare?.({ files: [f] })) return navigator.share({ files: [f] }).catch(() => {})
    const u = URL.createObjectURL(f), l = document.createElement('a'); l.href = u; l.download = f.name; l.click(); setTimeout(() => URL.revokeObjectURL(u), 9000)
    setMsg('Carte téléchargée.')
  }
  const canFinish = room.mode === 'duel' && a.reps < room.goal && !me.quit
  const gap = (x: number | null) => (x === null ? '-' : clock(x))
  const wm = room.wins[snap.myId] ?? 0, wo = Object.entries(room.wins).reduce((n, [k, v]) => (k === snap.myId ? n : n + v), 0)

  return (
    <main className="arena pad-t pad-b mx-auto min-h-dvh max-w-md overflow-x-clip" style={{ '--me': c.mine, '--op': c.theirs } as React.CSSProperties}>
      <header className="flex items-center justify-between px-5 py-3"><Logo size={24} /><Net snap={snap} /></header>
      <section className="relative px-5 pt-2 text-center">
        <motion.i aria-hidden className="pointer-events-none absolute top-0 left-1/2 block size-80 rounded-full" style={{ x: '-50%', background: `radial-gradient(circle, ${champ}77, transparent 65%)` }} initial={{ scale: 0 }} animate={{ scale: [0, 1.5, 1.1] }} transition={{ duration: 1 }} />
        <motion.svg viewBox="0 0 100 70" className="relative mx-auto w-28" aria-hidden initial={{ y: -260, rotate: -30 }} animate={{ y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 170, damping: 12, delay: .2 }}><path d="M8 62 L2 16 L28 36 L50 4 L72 36 L98 16 L92 62 Z" fill={champ} stroke="#fff" strokeWidth="3" strokeLinejoin="round" /></motion.svg>
        <motion.h1 className="sport relative mt-3 text-7xl break-words" initial={{ scale: 3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20, delay: .1 }} data-testid="result">{title}</motion.h1>
        <p className="sport relative mt-2 text-4xl" data-testid="final-time">{clock(end - start)}</p>
        <p className="relative mt-1 text-mute">{byQuit && !coop ? `${won ? opp.name : 'Tu'} ${won ? 'a' : 'as'} abandonné.` : coop ? `${reps(a.reps + b.reps)} à vous deux.` : `${a.reps} à ${b.reps}, ${Math.abs(a.reps - b.reps)} d’écart.`}</p>
        {wm + wo > 0 && <p className="lab relative mt-1 text-mute">Manches précédentes : {wm} à {wo}</p>}
      </section>

      <div className="mt-6 grid gap-2 px-5">
        {canFinish && <Big tone={c.mine} onClick={resume}>Terminer mes {room.goal}</Big>}
        <Big disabled={me.rematch} onClick={() => { play('lead'); s.rematch() }}>{me.rematch ? `En attente de ${opp.name}…` : opp.rematch ? 'Accepter la revanche' : 'Revanche'}</Big>
        <div className="grid grid-cols-2 gap-2">{'share' in navigator && <Big tone="dark" onClick={() => card(true)}>Partager</Big>}<Big tone="dark" className={'share' in navigator ? '' : 'col-span-2'} onClick={() => card(false)}>Télécharger</Big></div>
        {msg && <p className="text-center text-sm text-mute" role="status">{msg}</p>}
        {opp.rematch && !me.rematch && <p className="text-center">{opp.name} veut sa revanche !</p>}
      </div>

      <Chart me={me} opp={opp} colors={[c.mine, c.theirs]} start={start} end={last} goal={room.mode === 'duel' ? room.goal : null} />
      <Table names={[me.name, opp.name]} colors={[c.mine, c.theirs]} rows={[
        ['Pompes', a.reps, b.reps], ['Séries', a.series, b.series], ['Meilleure série', a.best, b.best],
        ['Moyenne par série', a.avg.toFixed(1), b.avg.toFixed(1)], ['Temps entre deux séries', gap(a.rest), gap(b.rest)],
      ]} />
      {!coop && <p className="mt-3 px-5 text-sm text-mute">Changements de leader : {leadChanges(me.sets, opp.sets)}</p>}
      <History d={me} start={start} />
      <div className="mt-6 grid gap-1 px-5 text-sm text-mute">
        {me.sets.length > 0 && <button className="h-11 underline" onClick={() => s.undo()}>Erreur de saisie ? Annuler ma dernière série</button>}
        <button className="h-11 underline" onClick={home}>Retour à l’accueil</button>
      </div>
    </main>
  )
}
