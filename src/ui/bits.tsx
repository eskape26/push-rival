import { AnimatePresence, animate, motion } from 'framer-motion'
import { type ReactNode, useEffect, useRef } from 'react'
import { COLORS } from '../core/game.ts'
import type { Snap } from '../core/session.ts'

export const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), p = (n: number) => String(n).padStart(2, '0')
  return (h ? h + ':' + p(Math.floor(s / 60) % 60) : p(Math.floor(s / 60))) + ':' + p(s % 60)
}
export const reps = (n: number) => `${n} pompe${n > 1 ? 's' : ''}`

/** Si les deux joueurs ont pris la même couleur, l'invité en reçoit une autre. */
export function tints({ me, opp, isHost }: Snap) {
  const host = (isHost ? me : opp)?.color ?? 'red'
  let guest = (isHost ? opp : me)?.color ?? 'blue'
  if (guest === host) guest = host === 'blue' ? 'red' : 'blue'
  return isHost ? { mine: COLORS[host], theirs: COLORS[guest] } : { mine: COLORS[guest], theirs: COLORS[host] }
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="sport inline-flex items-center" style={{ fontSize: size, letterSpacing: '-.01em' }} aria-label="PUSH RIVAL">
      <span style={{ color: COLORS.red }}>PUSH</span>
      <i aria-hidden className="mx-[.14em] block bg-white" style={{ width: '.09em', height: '.95em', transform: 'skewX(-14deg)' }} />
      <span style={{ color: COLORS.blue }}>RIVAL</span>
    </span>
  )
}

export function Num({ value, className = '', style }: { value: number; className?: string; style?: React.CSSProperties }) {
  const el = useRef<HTMLSpanElement>(null), last = useRef(value)
  useEffect(() => {
    const a = animate(last.current, value, { duration: .5, ease: 'easeOut', onUpdate: v => { if (el.current) el.current.textContent = String(Math.round(v)) } })
    last.current = value
    return () => { a.stop(); if (el.current) el.current.textContent = String(value) }
  }, [value])
  return <motion.span key={value} initial={{ scale: 1.18 }} animate={{ scale: 1 }} className={'inline-block ' + className} style={style}><span ref={el}>{last.current}</span></motion.span>
}

export function Ring({ ratio, color, children }: { ratio: number; color: string; children: ReactNode }) {
  const len = 2 * Math.PI * 44, r = Math.min(1, Math.max(0, ratio))
  return (
    <div className="relative aspect-square w-full">
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90 overflow-visible" aria-hidden>
        <circle cx="50" cy="50" r="44" fill="none" stroke={color} strokeOpacity=".17" strokeWidth="8" />
        <motion.circle cx="50" cy="50" r="44" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={len}
          initial={{ strokeDashoffset: len }} animate={{ strokeDashoffset: len * (1 - r), opacity: r ? 1 : 0 }} transition={{ type: 'spring', stiffness: 70, damping: 16 }}
          style={{ filter: `drop-shadow(0 0 5px ${color}99)` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  )
}

export function Big({ children, onClick, tone = 'white', disabled, className = '' }: { children: ReactNode; onClick?: () => void; tone?: 'white' | 'dark' | string; disabled?: boolean; className?: string }) {
  const look = tone === 'white' ? { background: '#fff', color: '#050507' } : tone === 'dark' ? { background: '#17171d', color: '#fff' } : { background: tone, color: '#050507' }
  return <motion.button whileTap={{ scale: .96 }} disabled={disabled} onClick={onClick} style={look} className={'sport h-15 w-full rounded-2xl px-4 text-2xl disabled:opacity-40 ' + className}>{children}</motion.button>
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-40 flex items-end bg-black/70" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div role="dialog" aria-label={title} className="pad-b mx-auto w-full max-w-md rounded-t-3xl bg-card p-5" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 400, damping: 38 }} onClick={e => e.stopPropagation()}>
            <h2 className="sport mb-4 text-3xl">{title}</h2>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Net({ snap }: { snap: Snap }) {
  const ok = snap.relays > 0
  const text = !ok ? 'Reconnexion…' : !snap.sent ? 'Envoi…' : snap.opp && !snap.seen ? 'Envoyé' : 'Synchronisé'
  return <span className="flex items-center gap-1.5 text-xs text-mute" role="status"><i className="block size-2 rounded-full" style={{ background: !ok ? '#ff8a00' : text === 'Synchronisé' ? '#3ddc84' : '#e8d44d' }} />{text}</span>
}
