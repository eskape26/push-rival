import { AnimatePresence, motion } from 'framer-motion'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type Doc, GRACE, milestones, REACTIONS, stats, total } from '../core/game.ts'
import { type Session, type Snap, store } from '../core/session.ts'
import { Big, clock, Logo, Net, Num, reps, Ring, Sheet, tints } from './bits.tsx'
import { buzz, play, setSound, soundOn } from './fx.ts'

const QUICK = [1, 5, 10, 15, 20, 25, 30]

function Side({ d, color, goal, room, you, status }: { d: Doc; color: string; goal: number; room: NonNullable<Snap['room']>; you: boolean; status: string }) {
  const n = total(d), pct = Math.min(100, Math.floor((n / goal) * 100))
  return (
    <section className="min-w-0 flex-1 text-center" aria-label={you ? 'Moi' : 'Adversaire'} data-testid={you ? 'me' : 'opp'}>
      <div className="mx-auto max-w-[168px]">
        <Ring ratio={n / goal} color={color}>
          <Num value={n} className="sport text-[4rem]" />
          <span className="lab text-sm text-mute">{room.mode === 'time' ? 'pompes' : `${pct} %`}</span>
        </Ring>
      </div>
      <p className="sport mt-2 h-6 truncate text-xl !leading-6">{d.name}{you && <span className="lab ml-1.5 text-sm text-mute not-italic">moi</span>}</p>
      <p className="truncate text-sm text-mute">{status || (room.mode === 'duel' ? (n >= goal ? 'Objectif atteint' : `${goal - n} restantes`) : `${d.sets.length} série${d.sets.length > 1 ? 's' : ''}`)}</p>
    </section>
  )
}

export function Duel({ s, snap, openCam, extra }: { s: Session; snap: Snap; openCam: () => void; extra: boolean }) {
  const room = snap.room!, me = snap.me!, opp = snap.opp!, c = tints(snap), now = s.now(), start = room.startAt!
  const a = total(me), b = total(opp), gap = a - b, coop = room.mode === 'coop', time = room.mode === 'time'
  const goal = time ? Math.max(a, b, 1) : room.goal
  const my = stats(me, start), his = stats(opp, start)
  const bell = start + room.dur * 1000, over = time && now >= bell

  const [sheet, setSheet] = useState<'custom' | 'talk' | 'menu' | 'quit' | null>(null)
  const [custom, setCustom] = useState('')
  const [sound, setS] = useState(soundOn())
  const [flash, setFlash] = useState<{ n: number; k: number } | null>(null)
  const [rest, setRest] = useState<number>(store.get('rest') ?? 60)
  const guard = useRef({ n: 0, t: 0 })

  const add = (n: number) => {
    // Double appui accidentel : même série deux fois de suite en un instant.
    const g = guard.current, t = Date.now()
    if (t - g.t < (g.n === n && n > 1 ? 1200 : 300)) return
    guard.current = { n, t }
    s.add(n); play('add'); buzz(25); setFlash({ n, k: t })
  }
  const undo = () => { s.undo(); buzz(15); guard.current.t = 0 }

  // Fin de récupération
  const since = my.last ? now - my.last : null, restLeft = rest && since !== null ? rest * 1000 - since : null
  const resting = restLeft !== null && restLeft > 0
  const was = useRef(false)
  useEffect(() => { if (was.current && !resting && restLeft !== null && restLeft > -1500) { play('rest'); buzz([80, 60, 80]) } was.current = resting }, [resting])

  const mins = Math.max(1, now - start) / 60000, pace = a / mins
  const team = a + b, left = coop ? room.goal - team : room.goal - a, teamPace = coop ? team / mins : pace
  const eta = !time && teamPace > 0 && left > 0 && mins > .25 ? (left / teamPace) * 60000 : null
  const status = (d: Doc, online: boolean, away: boolean) => (d.quit ? 'A abandonné' : d.paused ? `En pause ${clock(now - d.paused)}` : away ? 'Téléphone en veille' : !online ? 'Hors ligne' : '')
  const share = team ? (a / team) * 100 : 50

  return (
    <main className="arena mx-auto min-h-dvh max-w-md pb-64" style={{ '--me': c.mine, '--op': c.theirs } as React.CSSProperties}>
      <header className="pad-t flex items-center justify-between px-4">
        <Logo size={22} /><Net snap={snap} />
        <button onClick={() => setSheet('menu')} className="lab h-11 rounded-xl bg-card px-4 text-base">Menu</button>
      </header>

      <div className="mt-1 text-center" role="timer">
        <p className="sport text-6xl" style={{ color: over || (time && bell - now < 10000) ? '#ffb020' : '#fff' }} data-testid="clock">{clock(time ? bell - now + 999 : now - start)}</p>
        <p className="lab text-sm text-mute">{over ? `Saisis ta dernière série : ${Math.max(0, Math.ceil((bell + GRACE - now) / 1000))} s` : time ? 'Temps restant' : coop ? `Objectif commun ${room.goal}` : `Objectif ${room.goal}`}</p>
      </div>

      <div className="mt-3 flex gap-5 px-5">
        <Side d={me} color={c.mine} goal={goal} room={room} you status={status(me, true, false)} />
        <Side d={opp} color={c.theirs} goal={goal} room={room} you={false} status={status(opp, snap.oppOnline, snap.oppAway)} />
      </div>

      <div className="mt-4 px-5">
        <p className="sport text-center text-3xl" data-testid="gap">{coop ? `Ensemble ${team} / ${room.goal}` : gap > 0 ? `${reps(gap)} d’avance` : gap < 0 ? `${reps(-gap)} de retard` : 'Égalité parfaite'}</p>
        {coop ? (
          <div className="mt-2 flex h-4 overflow-hidden rounded-full bg-card">
            <motion.i className="block h-full" style={{ background: c.mine }} animate={{ width: `${Math.min(100, (a / room.goal) * 100)}%` }} />
            <motion.i className="ml-0.5 block h-full" style={{ background: c.theirs }} animate={{ width: `${Math.min(100, (b / room.goal) * 100)}%` }} />
          </div>
        ) : (
          <div className="relative mt-2 flex h-4 rounded-full" aria-hidden>
            <motion.i className="block h-full rounded-l-full" style={{ background: c.mine }} initial={false} animate={{ width: `${Math.min(94, Math.max(6, share))}%` }} transition={{ type: 'spring', stiffness: 90, damping: 14 }} />
            <i className="block h-full flex-1 rounded-r-full" style={{ background: c.theirs }} />
            <motion.i className="absolute -top-1.5 h-7 w-1.5 bg-white" style={{ skewX: -14, x: '-50%', boxShadow: '0 0 12px #fff' }} initial={false} animate={{ left: `${Math.min(94, Math.max(6, share))}%` }} transition={{ type: 'spring', stiffness: 90, damping: 14 }} />
          </div>
        )}
      </div>

      {/* Récupération */}
      <div className="mx-5 mt-5 flex items-center justify-between rounded-2xl bg-card p-3 pl-4">
        <div>
          <p className="text-sm text-mute">{resting ? 'Récupération' : 'Depuis ma dernière série'}</p>
          <p className="sport text-3xl">{since === null ? '--:--' : clock(resting ? restLeft! + 999 : since)}</p>
        </div>
        <div className="flex gap-1" role="radiogroup" aria-label="Durée de récupération">
          {[0, 30, 60, 90, 120].map(x => <button key={x} role="radio" aria-checked={rest === x} onClick={() => { setRest(x); store.set('rest', x) }} className={'lab h-11 min-w-10 rounded-lg px-1.5 text-base ' + (rest === x ? 'bg-white text-ink' : 'text-mute')}>{x || 'Off'}</button>)}
        </div>
      </div>

      <Table rows={[
        ['Séries', my.series, his.series], ['Meilleure série', my.best, his.best],
        ['Rythme / min', pace.toFixed(1), (b / mins).toFixed(1)],
        ...(coop || time ? [] : [['Restantes', Math.max(0, room.goal - a), Math.max(0, room.goal - b)] as Row]),
      ]} names={[me.name, opp.name]} colors={[c.mine, c.theirs]} />
      {eta !== null && <p className="mt-3 px-5 text-center text-sm text-mute">À ce rythme, {coop ? 'vous finissez' : 'tu finis'} dans environ {clock(eta)}.</p>}
      <History d={me} start={start} />

      {/* Pavé de saisie */}
      <div className="pad-b fixed inset-x-0 bottom-0 z-20 mx-auto max-w-md border-t border-line bg-ink px-3 pt-3">
        <AnimatePresence>{flash && <motion.b key={flash.k} className="sport pointer-events-none absolute -top-4 left-1/2 text-7xl" style={{ x: '-50%', color: c.mine, textShadow: '0 0 30px #000' }} initial={{ y: 20, opacity: 0, scale: .6 }} animate={{ y: [-10, -90], opacity: [1, 0], scale: 1.1 }} transition={{ duration: .9 }} onAnimationComplete={() => setFlash(null)}>+{flash.n}</motion.b>}</AnimatePresence>
        <div className="mb-2 grid grid-cols-4 gap-2">
          <Tool onClick={undo} disabled={!me.sets.length}>Annuler</Tool>
          <Tool onClick={openCam}>Caméra</Tool>
          <Tool onClick={() => setSheet('talk')}>Réagir</Tool>
          <Tool onClick={() => s.pause(!me.paused)} on={!!me.paused}>{me.paused ? 'Reprendre' : 'Pause'}</Tool>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {QUICK.map(n => <Key key={n} color={c.mine} strong={n >= 10} onClick={() => add(n)}>+{n}</Key>)}
          <Key color="#fff" strong={false} onClick={() => setSheet('custom')}><span className="text-2xl">Autre</span></Key>
        </div>
      </div>

      <Sheet open={sheet === 'custom'} onClose={() => setSheet(null)} title="Ma série">
        <form onSubmit={e => { e.preventDefault(); const n = Number(custom); if (n >= 1 && n <= 500) { add(n); setCustom(''); setSheet(null) } }}>
          <input autoFocus inputMode="numeric" value={custom} onChange={e => setCustom(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="0" aria-label="Nombre de pompes" className="sport mb-3 h-24 w-full rounded-2xl bg-ink text-center !text-7xl outline-none" />
          <button disabled={!(Number(custom) >= 1 && Number(custom) <= 500)} className="sport h-15 w-full rounded-2xl bg-white text-2xl text-ink disabled:opacity-40">Ajouter</button>
        </form>
      </Sheet>
      <Sheet open={sheet === 'talk'} onClose={() => setSheet(null)} title={`Envoyer à ${opp.name}`}>
        <div className="grid grid-cols-6 gap-2">{REACTIONS.slice(0, 6).map((r, i) => <motion.button whileTap={{ scale: .8 }} key={r} onClick={() => { if (s.react(i)) play('react') }} className="h-14 rounded-xl bg-ink text-3xl">{r}</motion.button>)}</div>
        <div className="mt-2 grid grid-cols-2 gap-2">{REACTIONS.slice(6).map((r, i) => <button key={r} onClick={() => { if (s.react(i + 6)) play('react'); setSheet(null) }} className="h-13 rounded-xl bg-ink px-2 last:col-span-2">{r}</button>)}</div>
      </Sheet>
      <Sheet open={sheet === 'menu'} onClose={() => setSheet(null)} title="Menu">
        <div className="grid gap-2">
          <Big tone="dark" onClick={() => { setSound(!sound); setS(!sound) }}>Son : {sound ? 'activé' : 'coupé'}</Big>
          {!extra && !me.quit && <Big tone="dark" onClick={() => setSheet('quit')}>Abandonner</Big>}
          <Big onClick={() => setSheet(null)}>Retour au duel</Big>
        </div>
        <p className="mt-4 text-sm text-mute">La pause prévient ton rival, mais le chrono commun continue. En cas de douleur, arrête-toi.</p>
      </Sheet>
      <Sheet open={sheet === 'quit'} onClose={() => setSheet(null)} title="Abandonner ?">
        <p className="mb-4 text-mute">{coop ? `${opp.name} pourra continuer sans toi.` : `La victoire ira à ${opp.name}. C’est définitif pour cette manche.`}</p>
        <div className="grid gap-2"><Big onClick={() => setSheet(null)}>Continuer</Big><Big tone="dark" onClick={() => { s.quit(); setSheet(null) }}>Abandonner</Big></div>
      </Sheet>
    </main>
  )
}

const Tool = ({ children, onClick, disabled, on }: { children: ReactNode; onClick: () => void; disabled?: boolean; on?: boolean }) =>
  <button onClick={onClick} disabled={disabled} className={'lab h-11 rounded-xl text-base disabled:opacity-40 ' + (on ? 'bg-white text-ink' : 'bg-card')}>{children}</button>
const Key = ({ children, onClick, color, strong }: { children: ReactNode; onClick: () => void; color: string; strong: boolean }) =>
  <motion.button whileTap={{ scale: .9 }} onClick={onClick} className="sport h-15 rounded-xl text-3xl" style={strong ? { background: color, color: '#050507' } : { background: '#17171d', color: '#fff' }}>{children}</motion.button>

export type Row = [string, ReactNode, ReactNode]
export function Table({ rows, names, colors }: { rows: Row[]; names: [string, string]; colors: [string, string] }) {
  return (
    <table className="mx-5 mt-5 w-[calc(100%-2.5rem)] text-right">
      <thead><tr className="text-sm text-mute"><td />{names.map((n, i) => <th key={i} scope="col" className="max-w-24 truncate pb-1 pl-2 font-semibold"><i className="mr-1.5 inline-block size-2 rounded-full" style={{ background: colors[i] }} />{n}</th>)}</tr></thead>
      <tbody>{rows.map(([l, x, y]) => <tr key={l} className="border-t border-line"><th scope="row" className="py-2 text-left text-sm font-medium text-mute">{l}</th><td className="sport text-2xl">{x}</td><td className="sport text-2xl">{y}</td></tr>)}</tbody>
    </table>
  )
}
export function History({ d, start }: { d: Doc; start: number }) {
  if (!d.sets.length) return null
  return (
    <section className="mt-6 px-5"><h2 className="lab mb-2 text-base text-mute">Mes séries</h2>
      <ol className="flex flex-wrap gap-2">{d.sets.map((x, k) => ({ x, k })).reverse().map(({ x, k }) => <li key={x.i} className="rounded-xl bg-card px-3 py-2 text-center"><span className="sport block text-2xl">+{x.n}</span><span className="text-xs text-mute">n° {k + 1}, {clock(x.t - start)}</span></li>)}</ol>
    </section>
  )
}

type Toast = { id: number; text: string; color?: string }
/** Compare chaque nouvel état au précédent pour annoncer ce qui vient de se passer. */
export function Events({ s, snap }: { s: Session; snap: Snap }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const [badge, setBadge] = useState<{ label: string; sub: string; k: number } | null>(null)
  const [fly, setFly] = useState<{ id: number; text: string; x: number }[]>([])
  const prev = useRef<{ round: number; sets: Set<number>; lead: number; mine: number; score: number; best: number; paused: boolean; quit: boolean; online: boolean } | null>(null)
  const id = useRef(0), c = tints(snap)
  const say = (text: string, color?: string) => { const t = { id: ++id.current, text, color }; setToasts(x => [...x.slice(-1), t]); setTimeout(() => setToasts(x => x.filter(y => y !== t)), 3200) }

  useEffect(() => {
    s.onReaction = i => { const f = { id: ++id.current, text: REACTIONS[i], x: 20 + Math.random() * 60 }; setFly(x => [...x.slice(-6), f]); play('react'); buzz(20); setTimeout(() => setFly(x => x.filter(y => y !== f)), 2800) }
    return () => { s.onReaction = () => {} }
  }, [s])
  useEffect(() => { if (!badge) return; const t = setTimeout(() => setBadge(null), 1900); return () => clearTimeout(t) }, [badge])

  const { room, me, opp, result } = snap
  useEffect(() => {
    if (!room || !me || !opp || result.phase === 'lobby') return
    const a = total(me), b = total(opp), p = prev.current, coop = room.mode === 'coop'
    const closed = opp.sets.filter(x => !x.o), score = coop ? a + b : a
    const myBest = Math.max(0, ...me.sets.filter(x => !x.o).map(x => x.n))
    const lead = Math.sign(a - b)
    prev.current = { round: room.round, sets: new Set(closed.map(x => x.i)), lead, mine: a, score, best: Math.max(p?.round === room.round ? p.best : 0, myBest), paused: !!opp.paused, quit: !!opp.quit, online: snap.oppOnline }
    if (!p || p.round !== room.round || result.phase === 'done') return // premier passage : rien à annoncer
    const fresh = closed.filter(x => !p.sets.has(x.i)).at(-1)
    if (!coop && lead < 0 && p.lead >= 0 && a + b > opp.sets[0]?.n) { say(`${opp.name} prend la tête : ${b} à ${a}`, c.theirs); play('over'); buzz([60, 50, 60]) }
    else if (fresh) say(`${opp.name} vient de terminer une série de ${fresh.n} !`, c.theirs)
    if (!coop && lead > 0 && p.lead < 0) { say('Tu viens de prendre la tête !', c.mine); play('lead') }
    if (!coop && lead === 0 && p.lead !== 0 && a) say('Égalité parfaite !')
    if (myBest > p.best && p.best) say(`Nouveau record de série : ${myBest} !`, c.mine)
    if (opp.quit && !p.quit) say(`${opp.name} a abandonné.`)
    else if (!!opp.paused !== p.paused) say(opp.paused ? `${opp.name} fait une pause.` : `${opp.name} est de retour.`)
    if (room.mode !== 'time') {
      const hit = milestones(room.goal).filter(m => p.score < m.at && score >= m.at).at(-1), left = room.goal - score
      if (hit) { setBadge({ label: hit.label, sub: left > 0 ? `Plus que ${left} pompe${left > 1 ? 's' : ''} !` : 'Objectif atteint', k: Date.now() }); play('badge'); buzz(40) }
    }
  }, [room, me, opp, result.phase])

  return (<>
    <div className="pad-t pointer-events-none fixed inset-x-0 top-0 z-30 mx-auto grid max-w-md gap-2 px-4" role="status">
      <AnimatePresence>{toasts.map(t => <motion.p layout key={t.id} className="rounded-2xl bg-[#1c1c24] px-4 py-3 text-center font-semibold shadow-xl shadow-black" style={{ border: `2px solid ${t.color ?? '#fff'}` }} initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, scale: .9 }}>{t.text}</motion.p>)}</AnimatePresence>
    </div>
    <AnimatePresence>{badge && (
      <motion.div key={badge.k} className="pointer-events-none fixed inset-0 z-30 grid place-items-center overflow-hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div className="w-[120%] py-6 text-center" style={{ background: c.mine, color: '#050507', rotate: -7 }} initial={{ x: '-110%' }} animate={{ x: 0 }} exit={{ x: '110%' }} transition={{ type: 'spring', stiffness: 240, damping: 26 }}><p className="sport text-7xl">{badge.label}</p><p className="lab mt-1 text-xl">{badge.sub}</p></motion.div>
      </motion.div>)}</AnimatePresence>
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-live="polite">
      {fly.map(f => <motion.b key={f.id} className={f.text.length > 3 ? 'sport absolute rounded-2xl px-4 py-3 text-3xl whitespace-nowrap text-ink' : 'absolute text-8xl'} style={{ left: `${f.text.length > 3 ? 50 : f.x}%`, x: '-50%', bottom: '32%', ...(f.text.length > 3 ? { background: c.theirs } : {}) }} initial={{ y: 80, opacity: 0, scale: .3 }} animate={{ y: [80, 0, -60, -260], opacity: [0, 1, 1, 0], scale: [.3, 1.15, 1, 1], rotate: [0, -6, 6, 0] }} transition={{ duration: 2.7, times: [0, .15, .7, 1] }}>{f.text}</motion.b>)}
    </div>
  </>)
}
