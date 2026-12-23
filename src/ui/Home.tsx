import { type ReactNode, useState } from 'react'
import { parseCode } from '../core/crypto.ts'
import { COLORS, LEVELS, type Mode, type Room } from '../core/game.ts'
import { type Profile, type Rules, store } from '../core/session.ts'
import { Big, Logo, reps, Sheet } from './bits.tsx'

const NAMES: Record<string, string> = { red: 'Rouge', blue: 'Bleu', lime: 'Vert', orange: 'Orange' }
export const MODES: Record<Mode, [string, string]> = {
  duel: ['Duel', 'Le premier à l’objectif gagne.'],
  coop: ['Coop', 'Un objectif commun, à deux.'],
  time: ['Time attack', 'Le maximum dans le temps imparti.'],
}
export const rule = (r: Rules | Room) => (r.mode === 'time' ? `${r.dur / 60} min, max de pompes` : r.mode === 'coop' ? `${r.goal} pompes à deux` : `${reps(r.goal)} chacun`)

const Label = ({ children }: { children: ReactNode }) => <h2 className="lab mt-6 mb-2 text-base text-mute">{children}</h2>

export function ProfileForm({ p, set }: { p: Profile; set: (p: Profile) => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-card p-2 pl-4">
      <input value={p.name} maxLength={14} onChange={e => set({ ...p, name: e.target.value })} placeholder="Ton pseudo" aria-label="Pseudo" autoComplete="nickname" enterKeyHint="done"
        className="lab h-11 min-w-0 flex-1 bg-transparent text-xl outline-none placeholder:text-mute/70" />
      <div className="flex" role="radiogroup" aria-label="Couleur">
        {Object.entries(COLORS).map(([k, c]) => (
          <button key={k} role="radio" aria-checked={p.color === k} aria-label={NAMES[k]} onClick={() => set({ ...p, color: k })} className="grid h-11 w-9 place-items-center">
            <i className="block rounded-full transition-all" style={{ background: c, width: p.color === k ? 26 : 16, height: p.color === k ? 26 : 16, boxShadow: p.color === k ? `0 0 0 2px #050507, 0 0 0 4px ${c}` : 'none' }} />
          </button>
        ))}
      </div>
    </div>
  )
}

export function Home({ create, join, error }: { create: (p: Profile, r: Rules) => Promise<void>; join: (code: string) => void; error: string }) {
  const [p, setP] = useState<Profile>(store.get('profile') ?? { name: '', color: 'red' })
  const [mode, setMode] = useState<Mode>('duel')
  const [goal, setGoal] = useState(300)
  const [custom, setCustom] = useState<string | null>(null)
  const [min, setMin] = useState(10)
  const [sheet, setSheet] = useState(false)
  const [link, setLink] = useState('')
  const [busy, setBusy] = useState(false)
  const last = store.get<string>('last')
  const each = custom === null ? goal : Math.min(5000, Math.max(0, Math.floor(Number(custom)) || 0))
  const code = parseCode(link)

  return (
    <main className="arena pad-t pad-b mx-auto min-h-dvh max-w-md px-5" style={{ '--me': COLORS.red, '--op': COLORS.blue } as React.CSSProperties}>
      <header className="pt-8 pb-7">
        <h1><Logo size={68} /></h1>
        <p className="lab mt-3 text-xl text-white">One goal. Two rivals.</p>
      </header>

      {last && <button onClick={() => join(last)} className="lab mb-5 flex h-13 w-full items-center justify-between rounded-2xl border border-white/30 px-4 text-lg">Reprendre ma dernière partie <span aria-hidden>→</span></button>}

      <ProfileForm p={p} set={setP} />

      <Label>Mode</Label>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Mode">
        {(Object.keys(MODES) as Mode[]).map(m => (
          <button key={m} role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={'lab h-12 rounded-xl text-lg ' + (mode === m ? 'bg-white text-ink' : 'bg-card')}>{MODES[m][0]}</button>
        ))}
      </div>
      <p className="mt-2 text-sm text-mute">{MODES[mode][1]}</p>

      {mode === 'time' ? (<>
        <Label>Durée</Label>
        <div className="grid grid-cols-4 gap-2">
          {[2, 5, 10, 20].map(m => <button key={m} aria-pressed={min === m} onClick={() => setMin(m)} className={'sport h-16 rounded-xl text-2xl ' + (min === m ? 'bg-white text-ink' : 'bg-card')}>{m} min</button>)}
        </div>
      </>) : (<>
        <Label>Objectif par joueur</Label>
        <div className="grid grid-cols-3 gap-2">
          {LEVELS.map(([name, n]) => {
            const on = custom === null && goal === n
            return <button key={n} aria-pressed={on} onClick={() => { setGoal(n); setCustom(null) }} className={'flex h-19 flex-col items-center justify-center rounded-xl ' + (on ? 'bg-white text-ink' : 'bg-card')}><span className="sport text-4xl">{n}</span><span className={'lab text-sm ' + (on ? '' : 'text-mute')}>{name}</span></button>
          })}
          <label className={'flex h-19 flex-col items-center justify-center rounded-xl ' + (custom !== null ? 'bg-white text-ink' : 'bg-card')}>
            <input inputMode="numeric" value={custom ?? ''} placeholder="?" aria-label="Objectif libre" onFocus={() => setCustom(custom ?? '')} onChange={e => setCustom(e.target.value.replace(/\D/g, '').slice(0, 4))} className="sport w-full bg-transparent text-center !text-4xl outline-none placeholder:text-mute" />
            <span className={'lab text-sm ' + (custom !== null ? '' : 'text-mute')}>Custom</span>
          </label>
        </div>
      </>)}

      <div className="mt-7 grid gap-3">
        <Big disabled={busy || !p.name.trim() || (mode !== 'time' && each < 1)} onClick={async () => {
          setBusy(true); const me = { ...p, name: p.name.trim() }; store.set('profile', me)
          await create(me, { mode, goal: mode === 'coop' ? each * 2 : mode === 'time' ? 1 : each, dur: mode === 'time' ? min * 60 : 0 }); setBusy(false)
        }}>Créer un duel</Big>
        {!p.name.trim() && <p className="text-center text-sm text-mute">Choisis un pseudo pour créer la partie.</p>}
        {error && <p className="text-center text-sm text-[#ffb020]" role="alert">{error}</p>}
        <Big tone="dark" onClick={() => setSheet(true)}>Rejoindre un duel</Big>
      </div>

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Rejoindre">
        <p className="mb-3 text-mute">Ouvre simplement le lien reçu, ou colle-le ici.</p>
        <input value={link} onChange={e => setLink(e.target.value)} placeholder="https://…" aria-label="Lien d’invitation" className="mb-3 h-13 w-full rounded-xl bg-ink px-4 outline-none" />
        {link && !code && <p className="mb-3 text-sm text-[#ffb020]">Ce lien est incomplet. Copie-le en entier.</p>}
        <Big disabled={!code} onClick={() => join(code!.code)}>Rejoindre</Big>
      </Sheet>
    </main>
  )
}
