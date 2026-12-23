import { AnimatePresence, motion } from 'framer-motion'
import QRCode from 'qrcode'
import { useEffect, useState } from 'react'
import { COLORS, type Doc } from '../core/game.ts'
import { type Profile, type Session, type Snap, store } from '../core/session.ts'
import { Big, Logo, Net, tints } from './bits.tsx'
import { play } from './fx.ts'
import { MODES, ProfileForm, rule } from './Home.tsx'

export function Join({ s, snap }: { s: Session; snap: Snap }) {
  const [p, setP] = useState<Profile>(store.get('profile') ?? { name: '', color: 'blue' })
  const host = snap.opp
  return (
    <main className="arena pad-t pad-b mx-auto flex min-h-dvh max-w-md flex-col px-5" style={{ '--me': COLORS.blue, '--op': COLORS[host?.color ?? 'red'] } as React.CSSProperties}>
      <header className="py-4"><Logo size={34} /></header>
      <div className="flex flex-1 flex-col justify-center py-8">
        <p className="lab text-xl text-mute">{host ? 'Tu es défié par' : snap.relays ? 'Recherche de la partie…' : 'Connexion…'}</p>
        <h1 className="sport mt-1 text-7xl break-words" style={{ color: COLORS[host?.color ?? 'red'] }}>{host?.name ?? '…'}</h1>
        {snap.room && <p className="sport mt-4 text-3xl">{MODES[snap.room.mode][0]} : {rule(snap.room)}</p>}
        {!host && snap.relays > 0 && <p className="mt-3 text-mute">Si rien n’apparaît, demande à ton pote d’ouvrir la partie sur son téléphone.</p>}
      </div>
      <ProfileForm p={p} set={setP} />
      <Big className="mt-3" disabled={!p.name.trim()} onClick={() => { const me = { ...p, name: p.name.trim() }; store.set('profile', me); s.join(me) }}>Relever le défi</Big>
      <p className="mt-3 text-center text-sm text-mute">Aucun compte, aucune installation.</p>
    </main>
  )
}

function Fighter({ d, color, tag, online }: { d: Doc | null; color: string; tag: string; online: boolean }) {
  return (
    <motion.div layout className="flex min-w-0 flex-1 flex-col items-center rounded-3xl p-4" style={{ background: d ? `linear-gradient(180deg, ${color}38, #111116 75%)` : '#111116' }}>
      <span className="lab text-sm text-mute">{tag}</span>
      <span className="sport my-3 grid size-20 place-items-center rounded-full text-5xl text-ink" style={{ background: d ? color : '#24242d' }}>{d ? [...d.name][0] : '?'}</span>
      <span className="sport w-full truncate text-center text-2xl">{d?.name ?? 'En attente'}</span>
      <span className="mt-2 flex items-center gap-1.5 text-sm text-mute"><i className="block size-2 rounded-full" style={{ background: online ? '#3ddc84' : '#5a5a66' }} />{!d ? 'Pas encore là' : !online ? 'Hors ligne' : d.ready ? 'Prêt' : 'Connecté'}</span>
    </motion.div>
  )
}

export function Lobby({ s, snap, link }: { s: Session; snap: Snap; link: string }) {
  const { room, me, opp, isHost } = snap, c = tints(snap)
  const [qr, setQr] = useState(''), [copied, setCopied] = useState(false)
  useEffect(() => { if (isHost) QRCode.toDataURL(link, { margin: 2, width: 440, errorCorrectionLevel: 'M' }).then(setQr) }, [link, isHost])
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { prompt('Copie ce lien :', link) } }
  const share = () => navigator.share({ title: 'PUSH RIVAL', text: `Je te défie sur PUSH RIVAL (${rule(room!)}). T’es prêt ?`, url: link }).catch(() => {})
  return (
    <main className="arena pad-t pad-b mx-auto flex min-h-dvh max-w-md flex-col px-5" style={{ '--me': c.mine, '--op': c.theirs } as React.CSSProperties}>
      <header className="flex items-center justify-between py-4"><Logo size={28} /><Net snap={snap} /></header>
      <p className="sport my-3 text-center text-3xl">{room ? `${MODES[room.mode][0]} : ${rule(room)}` : '…'}</p>
      <div className="relative flex gap-2">
        <Fighter d={me} color={c.mine} tag="Toi" online={snap.relays > 0} />
        <Fighter d={opp} color={c.theirs} tag="Rival" online={snap.oppOnline} />
        <motion.b className="sport absolute top-1/2 left-1/2 text-6xl" style={{ x: '-50%', y: '-50%', textShadow: '0 0 24px #000, 0 2px 0 #000' }} animate={{ scale: [1, 1.18, 1], rotate: [-4, 3, -4] }} transition={{ duration: 1.5, repeat: Infinity }}>VS</motion.b>
      </div>

      {isHost && !opp && (
        <section className="mt-5 grid gap-3">
          {'share' in navigator && <Big onClick={share}>Envoyer le lien</Big>}
          <Big tone={'share' in navigator ? 'dark' : 'white'} onClick={copy}>{copied ? 'Lien copié' : 'Copier le lien'}</Big>
          <div className="flex items-center gap-4 rounded-2xl bg-card p-3">
            {qr && <img src={qr} alt="QR code d’invitation" className="size-32 rounded-lg" />}
            <div className="min-w-0"><p className="text-sm text-mute">Partie</p><p className="sport text-2xl">#{s.code.slice(0, 6)}</p><p className="mt-1 text-sm text-mute">À côté l’un de l’autre ? Il scanne ce code avec son appareil photo.</p></div>
          </div>
        </section>
      )}

      <div className="mt-auto pt-6">
        {snap.full ? (
          <p className="rounded-2xl bg-card p-4 text-center">Cette partie a déjà deux joueurs. Si c’est toi dans un autre navigateur, {opp?.name ?? 'le créateur'} vient de recevoir une demande pour te rendre ta place, avec ton score.</p>
        ) : (<>
          {opp && <p className="mb-3 text-center text-sm text-mute">{me?.ready ? (opp.ready ? 'Départ imminent…' : `En attente de ${opp.name}…`) : 'Le compte à rebours part dès que vous êtes prêts tous les deux.'}</p>}
          <Big tone={me?.ready ? 'dark' : c.mine} disabled={!opp || !room} onClick={() => { play('lead'); s.setReady(!me?.ready) }}>{me?.ready ? 'Annuler' : 'Je suis prêt'}</Big>
          <p className="mt-3 text-center text-sm text-mute">Prenez vos pauses librement et arrêtez en cas de douleur.</p>
        </>)}
      </div>
    </main>
  )
}

export function Countdown({ left }: { left: number }) {
  const n = Math.ceil(left / 1000), label = n > 3 ? 'Prêts ?' : n > 0 ? String(n) : 'GO !'
  useEffect(() => { play(n > 3 ? 'react' : n > 0 ? 'tick' : 'go') }, [n])
  return (
    <div className="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-ink/85" role="alert">
      <AnimatePresence mode="popLayout"><motion.b key={label} className="sport text-[11rem]" style={label.length > 3 ? { fontSize: '6.5rem' } : {}} initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: .5, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}>{label}</motion.b></AnimatePresence>
    </div>
  )
}
