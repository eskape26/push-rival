import { lazy, Suspense, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { parseCode } from '../core/crypto.ts'
import { COLORS } from '../core/game.ts'
import { type Profile, type Rules, Session } from '../core/session.ts'
import { Big, Sheet } from './bits.tsx'
import { Duel, Events } from './Duel.tsx'
import { End } from './End.tsx'
import { Home } from './Home.tsx'
import { Countdown, Join, Lobby } from './Lobby.tsx'

const Camera = lazy(() => import('./Camera.tsx'))
const linkOf = (code: string) => location.origin + location.pathname + '#' + code

export function App() {
  const [s, setS] = useState<Session | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(!!parseCode(location.hash))
  const cur = useRef<Session | null>(null)
  const show = (x: Session | null) => { cur.current?.close(); cur.current = x; setS(x) }

  const follow = useCallback(async () => {
    const c = parseCode(location.hash)
    if (!c) { show(null); setLoading(false); return }
    if (cur.current?.code === c.code) return
    try { show(await Session.open(c.code)) } catch { setError('Impossible d’ouvrir la partie. Mets ton navigateur à jour ou essaie dans Safari ou Chrome.') }
    setLoading(false)
  }, [])
  useEffect(() => { follow(); addEventListener('hashchange', follow); return () => removeEventListener('hashchange', follow) }, [follow])

  const create = async (p: Profile, r: Rules) => {
    try { const x = await Session.create(p, r); show(x); history.pushState(null, '', '#' + x.code); scrollTo(0, 0) }
    catch { setError('Création impossible dans ce navigateur. Essaie dans Safari ou Chrome.') }
  }
  if (s) return <Game key={s.code} s={s} home={() => { history.pushState(null, '', location.pathname); follow() }} />
  if (loading) return null
  return <Home create={create} join={code => { location.hash = code }} error={error} />
}

function Game({ s, home }: { s: Session; home: () => void }) {
  const snap = useSyncExternalStore(s.subscribe, s.getSnap)
  const { room, me, opp, result, knock } = snap, { phase } = result
  const [cam, setCam] = useState(false), [extra, setExtra] = useState(false), [go, setGo] = useState(false)

  // Les chronos avancent à partir de l'heure commune, pas d'un compteur local.
  useEffect(() => { const t = setInterval(() => s.refresh(), phase === 'countdown' ? 80 : 250); return () => clearInterval(t) }, [s, phase === 'countdown'])
  const was = useRef(phase)
  useEffect(() => {
    if (was.current === 'countdown' && phase === 'live') { setGo(true); setTimeout(() => setGo(false), 800) }
    if (phase !== 'live' && phase !== 'done') setCam(false)
    if (phase === 'done' && was.current === 'live') { setCam(false); setExtra(false) }
    if (phase !== was.current) scrollTo(0, 0)
    was.current = phase
  }, [phase])
  useEffect(() => { setExtra(false); setCam(false) }, [room?.round])
  // L'écran reste allumé pendant le défi.
  useEffect(() => {
    if (phase !== 'live') return
    let lock: WakeLockSentinel | undefined, dead = false
    const ask = () => { if (!document.hidden) navigator.wakeLock?.request('screen').then(l => { if (dead) l.release(); else lock = l }).catch(() => {}) }
    ask(); document.addEventListener('visibilitychange', ask)
    return () => { dead = true; lock?.release(); document.removeEventListener('visibilitychange', ask) }
  }, [phase])

  // « Terminer mes 300 » : l'écran de fin revient dès que l'objectif est atteint.
  const mine = me?.sets.reduce((x, y) => x + y.n, 0) ?? 0, finished = !!room && mine >= room.goal
  useEffect(() => { if (extra && finished) { const t = setTimeout(() => { setExtra(false); setCam(false); scrollTo(0, 0) }, 2000); return () => clearTimeout(t) } }, [extra, finished])

  if (!me) return <Join s={s} snap={snap} />
  const playing = room && opp && !snap.full && phase !== 'lobby'
  return (<>
    {!playing ? <Lobby s={s} snap={snap} link={linkOf(s.code)} />
      : phase === 'done' && !extra ? <End s={s} snap={snap} resume={() => { setExtra(true); scrollTo(0, 0) }} home={home} />
      : <Duel key={room.round} s={s} snap={snap} openCam={() => setCam(true)} extra={extra} />}
    {playing && cam && <Suspense><Camera s={s} snap={snap} close={() => setCam(false)} /></Suspense>}
    {playing && <Events s={s} snap={snap} />}
    {playing && phase === 'countdown' && <Countdown left={room.startAt! - s.now()} />}
    {go && <Countdown left={0} />}
    <Sheet open={!!knock} onClose={() => s.answerKnock(false)} title="Nouvelle connexion">
      <p className="mb-4 text-mute">« {knock?.name} » demande la place de {opp?.name} depuis un autre téléphone ou navigateur. Si c’est bien ton rival, il récupère son score.</p>
      <div className="grid gap-2"><Big tone={COLORS.lime} onClick={() => s.answerKnock(true)}>C’est bien mon rival</Big><Big tone="dark" onClick={() => s.answerKnock(false)}>Refuser</Big></div>
    </Sheet>
  </>)
}
