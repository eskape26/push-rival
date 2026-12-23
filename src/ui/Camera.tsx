import type { PoseLandmarker } from '@mediapipe/tasks-vision'
import { useEffect, useRef, useState } from 'react'
import { total } from '../core/game.ts'
import { makeCounter } from '../core/reps.ts'
import type { Session, Snap } from '../core/session.ts'
import { Big, tints } from './bits.tsx'
import { buzz, play } from './fx.ts'

const ARMS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24]]
const asset = (p: string) => new URL('pose/' + p, document.baseURI).href

/** Tout se passe sur le téléphone : aucune image n'est enregistrée ni envoyée. */
export default function Camera({ s, snap, close }: { s: Session; snap: Snap; close: () => void }) {
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const serie = useRef<{ i: number; n: number }>({ i: 0, n: 0 })
  const [n, setN] = useState(0), [hint, setHint] = useState('Chargement de la caméra…'), [ok, setOk] = useState(false), [err, setErr] = useState('')
  const c = tints(snap)

  const bump = (d: number) => {
    const x = serie.current
    x.n = Math.max(0, x.n + d)
    if (!x.i) { if (x.n) x.i = s.add(x.n, true) } else { s.setSerie(x.i, x.n); if (!x.n) x.i = 0 }
    setN(x.n)
  }

  useEffect(() => {
    let dead = false, raf = 0, stream: MediaStream | undefined, lm: PoseLandmarker | undefined
    ;(async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError')
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } })
        const v = video.current!
        if (dead) return stream.getTracks().forEach(t => t.stop())
        v.srcObject = stream; await v.play()
        setHint('Chargement du détecteur (une seule fois)…')
        const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision')
        const files = await FilesetResolver.forVisionTasks(asset('wasm'))
        const make = (delegate: 'GPU' | 'CPU') => PoseLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: asset('pose_landmarker_lite.task'), delegate }, runningMode: 'VIDEO', numPoses: 1 })
        lm = await make('GPU').catch(() => make('CPU'))
        if (dead) return lm.close()
        const count = makeCounter(), g = canvas.current!.getContext('2d')!
        let last = -1, prevHint = '', rest = 0
        const loop = () => {
          if (dead) return
          raf = requestAnimationFrame(loop)
          if (v.currentTime === last || !v.videoWidth || performance.now() < rest) return
          last = v.currentTime
          const now = performance.now(), r = lm!.detectForVideo(v, now), img = r.landmarks[0]
          // Au plus la moitié du temps en analyse : les boutons restent réactifs sur un téléphone lent.
          rest = performance.now() + Math.max(30, performance.now() - now)
          const st = count(img, now)
          if (st.counted) { bump(1); play('rep'); buzz(20) }
          if (st.hint !== prevHint) { prevHint = st.hint; setHint(st.hint); setOk(st.ok) }
          const cv = canvas.current!; cv.width = v.videoWidth; cv.height = v.videoHeight
          if (img) {
            g.lineWidth = 5; g.lineCap = 'round'; g.strokeStyle = st.ok ? c.mine : '#ffb020'
            for (const [a, b] of ARMS) if ((img[a].visibility ?? 0) > .5 && (img[b].visibility ?? 0) > .5) { g.beginPath(); g.moveTo(img[a].x * cv.width, img[a].y * cv.height); g.lineTo(img[b].x * cv.width, img[b].y * cv.height); g.stroke() }
          }
        }
        loop()
      } catch (e) {
        if (dead) return
        const name = (e as Error).name
        setErr(name === 'NotAllowedError' ? 'Accès à la caméra refusé. Autorise-la dans les réglages du navigateur, ou saisis tes séries à la main.' : name === 'NotFoundError' ? 'Aucune caméra trouvée. Saisis tes séries à la main.' : 'Le comptage par caméra ne marche pas dans ce navigateur. Ouvre le lien dans Safari ou Chrome, ou saisis tes séries à la main.')
      }
    })()
    return () => {
      dead = true; cancelAnimationFrame(raf); stream?.getTracks().forEach(t => t.stop()); lm?.close()
      if (serie.current.i) s.setSerie(serie.current.i, serie.current.n, true)
    }
  }, [])

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-ink" role="dialog" aria-label="Comptage par caméra">
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <video ref={video} playsInline muted className="absolute inset-0 size-full -scale-x-100 object-contain" />
        <canvas ref={canvas} className="absolute inset-0 size-full -scale-x-100 object-contain" />
        <div className="pad-t absolute inset-x-0 top-0 flex justify-between bg-gradient-to-b from-black/80 to-transparent px-5 pb-8">
          <p className="sport text-3xl">{snap.me!.name} {total(snap.me)}</p><p className="sport text-3xl">{snap.opp!.name} {total(snap.opp)}</p>
        </div>
        {!err && <p className="sport absolute inset-x-0 bottom-20 text-center text-[11rem]" style={{ textShadow: '0 0 40px #000, 0 4px 12px #000' }} data-testid="cam-count">{n}</p>}
        {!err && <p className="absolute inset-x-6 bottom-4 rounded-2xl px-4 py-3 text-center font-semibold" style={ok ? { background: '#050507cc' } : { background: '#ffb020', color: '#050507' }} role="status" data-testid="cam-hint">{hint}</p>}
        {err && <p className="absolute inset-0 grid place-items-center p-8 text-center text-lg">{err}</p>}
      </div>
      <div className="pad-b mx-auto w-full max-w-md p-3">
        {!err && <p className="mb-3 text-center text-sm text-mute">Bêta : vérifie le total et corrige avec −1 ou +1. Téléphone au sol, à 1 ou 2 m, corps entier visible, seul dans le cadre. L’image reste sur ton téléphone.</p>}
        <div className="flex gap-2">
          {!err && <><button aria-label="Retirer une pompe" disabled={!n} onClick={() => bump(-1)} className="sport size-15 shrink-0 rounded-2xl bg-card text-3xl disabled:opacity-40">−1</button><button aria-label="Ajouter une pompe" onClick={() => bump(1)} className="sport size-15 shrink-0 rounded-2xl bg-card text-3xl">+1</button></>}
          <Big onClick={close}>{n ? 'Terminer la série' : 'Fermer'}</Big>
        </div>
      </div>
    </div>
  )
}
