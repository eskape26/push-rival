import { type Box, makeBox, makeMe, type Me, newSecret, parseCode, topicOf } from './crypto.ts'
import { blank, cleanDoc, cleanRoom, type Doc, inRound, judge, type Mode, REACTIONS, type Result, type Room } from './game.ts'
import { Net } from './net.ts'

const HB = 4000
export type Profile = { name: string; color: string }
export type Rules = { goal: number; mode: Mode; dur: number }
type Saved = { jwk: JsonWebKey; room: Room | null; docs: Record<string, Doc>; offset: number; at: number }

export type Snap = {
  room: Room | null; me: Doc | null; opp: Doc | null; myId: string; isHost: boolean
  relays: number; oppOnline: boolean; oppAway: boolean
  /** ma dernière action est arrivée à un relais / sur le téléphone adverse */
  sent: boolean; seen: boolean
  full: boolean; knock: { id: string; name: string } | null; result: Result
}

const LS = 'pushrival:'
export const store = {
  get<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem(LS + k) ?? 'null') } catch { return null } },
  set(k: string, v: unknown) { try { localStorage.setItem(LS + k, JSON.stringify(v)) } catch { /* navigation privée pleine : le relais garde la partie */ } },
}

export class Session {
  room: Room | null = null
  docs: Record<string, Doc> = {}
  snap!: Snap
  onReaction: (i: number) => void = () => {}
  private subs = new Set<() => void>()
  private net!: Net
  private box!: Box
  private offset = 0
  private samples: { rtt: number; off: number }[] = []
  private pings = 0
  private oppSeen = 0
  private oppAway = false
  private oppHasDoc = 0
  private ackedDoc = 0
  private knock: Snap['knock'] = null
  private ignored = new Set<string>()
  private liveIds = new Set<string>()
  private busy: Record<string, boolean> = {}
  private dirty: Record<string, boolean> = {}
  private inbox: Promise<void> = Promise.resolve()
  private timers: ReturnType<typeof setInterval>[] = []
  private hiddenAt = 0
  private lastReact = 0

  private constructor(readonly code: string, private secret: string, private hostId: string, private self: Me) {}

  static async create(p: Profile, rules: Rules) {
    const me = await makeMe(), secret = newSecret()
    const s = new Session(secret + me.id, secret, me.id, me)
    s.room = { v: 1, host: me.id, guest: null, prev: null, ...rules, round: 1, startAt: null, wins: {} }
    s.join(p, false)
    await s.boot()
    return s
  }
  static async open(code: string) {
    const c = parseCode(code)
    if (!c) return null
    const saved = store.get<Saved>('room:' + c.code)
    const s = new Session(c.code, c.secret, c.hostId, await makeMe(saved?.jwk))
    if (saved) { s.room = saved.room; s.docs = saved.docs; s.offset = saved.offset }
    // Page fermée en pleine série caméra : la série est validée telle quelle.
    if (s.mine?.sets.some(x => x.o)) s.edit({ ...s.mine, sets: s.mine.sets.map(({ i, n, t }) => ({ i, n, t })) })
    await s.boot()
    return s
  }

  get isHost() { return this.self.id === this.hostId }
  private get mine(): Doc | null { return this.docs[this.self.id] ?? null }
  private get oppId() { return this.room && (this.isHost ? this.room.guest : this.room.host) }
  now = () => Date.now() + this.offset

  private async boot() {
    this.box = await makeBox(this.secret, this.self)
    this.save(); this.emit()
    this.net = new Net('pushrival1/' + (await topicOf(this.secret)), m => { this.inbox = this.inbox.then(() => this.receive(m)) }, () => {
      this.push('room'); this.push('doc'); this.beat(); this.pings = 0
    }, () => this.emit())
    this.timers.push(setInterval(() => { this.beat(); this.net.redial(true); this.emit() }, HB))
    this.timers.push(setInterval(() => this.ping(), 1000))
    document.addEventListener('visibilitychange', this.vis)
    window.addEventListener('online', this.wake)
    window.addEventListener('pageshow', this.shown)
  }
  close() {
    this.beat(true); this.timers.forEach(clearInterval)
    document.removeEventListener('visibilitychange', this.vis)
    window.removeEventListener('online', this.wake); window.removeEventListener('pageshow', this.shown)
    setTimeout(() => this.net.close(), 300)
  }
  private wake = () => this.net.redial()
  private shown = (e: PageTransitionEvent) => { if (e.persisted) this.net.redial() }
  private vis = () => {
    if (document.hidden) { this.hiddenAt = Date.now(); this.beat(true) }
    else if (Date.now() - this.hiddenAt > 4000) this.net.redial()
    else this.beat()
  }

  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  getSnap = () => this.snap
  private emit() {
    const room = this.room, me = inRound(this.mine, room), opp = inRound((this.oppId && this.docs[this.oppId]) || null, room)
    const oppOnline = Date.now() - this.oppSeen < 11_000
    this.snap = {
      room, me, opp, myId: this.self.id, isHost: this.isHost, relays: this.net?.up ?? 0,
      oppOnline: oppOnline && !this.oppAway, oppAway: this.oppAway,
      sent: this.ackedDoc >= (this.mine?.v ?? 0), seen: this.oppHasDoc >= (this.mine?.v ?? 0),
      full: !this.isHost && !!this.mine && !!room?.guest && room.guest !== this.self.id, knock: this.knock,
      result: room ? judge(room, this.isHost ? me : opp, this.isHost ? opp : me, this.now()) : { phase: 'lobby', winner: null, endAt: null, byQuit: false },
    }
    this.subs.forEach(f => f())
  }
  refresh() { this.emit() }
  private save() {
    store.set('room:' + this.code, { jwk: this.self.jwk, room: this.room, docs: this.docs, offset: this.offset, at: Date.now() } satisfies Saved)
    if (this.mine) store.set('last', this.code)
  }

  // ---------- envoi ----------
  /** Envoie toujours l'état le plus récent, un envoi à la fois (l'ordre est donc garanti). */
  private async push(k: 'doc' | 'room') {
    if (k === 'room' ? !this.isHost || !this.room : !this.mine) return
    if (!this.net) return
    if (this.busy[k]) { this.dirty[k] = true; return }
    this.busy[k] = true
    do {
      this.dirty[k] = false
      const data = k === 'room' ? this.room! : this.mine!
      const ok = await this.net.publish(k === 'room' ? 'room' : 'p/' + this.self.id, await this.box.seal({ k, data }), true)
      if (ok && k === 'doc') { this.ackedDoc = Math.max(this.ackedDoc, data.v); this.emit() }
    } while (this.dirty[k])
    this.busy[k] = false
  }
  private async live(body: object) { this.net.publish('live', await this.box.seal(body), false) }
  private beat(away = false) {
    const o = this.oppId
    this.live({ k: 'hb', away, room: this.room?.v ?? 0, doc: (o && this.docs[o]?.v) || 0 })
    // Pas encore accepté dans la partie : on continue de frapper à la porte.
    if (!this.isHost && this.mine && this.room?.guest !== this.self.id) this.push('doc')
  }
  /** Horloge commune = celle du créateur. L'invité mesure son décalage (méthode NTP). */
  private ping() {
    if (this.isHost || !this.net.up) return
    if (this.pings++ < 6 || this.pings % 15 === 0) this.live({ k: 'ping', t: Date.now() })
  }

  // ---------- réception ----------
  private async receive(payload: string) {
    const m = await this.box.open(payload)
    if (!m) return
    const { from, body } = m, opp = this.oppId
    if (from === this.self.id) {
      // Même joueur dans un autre onglet : on reprend son état s'il est plus récent.
      if (body.k === 'doc') { const d = cleanDoc(body.data); if (d && this.mine && d.v > this.mine.v) { this.docs[from] = d; this.changed() } }
      if (body.k === 'room' && this.isHost) { const r = cleanRoom(body.data); if (r && r.v > (this.room?.v ?? 0)) { this.room = r; this.changed() } }
      return
    }
    switch (body.k) {
      case 'room': {
        const r = from === this.hostId ? cleanRoom(body.data) : null
        if (r && r.host === this.hostId && r.v > (this.room?.v ?? 0)) { this.room = r; this.changed() }
        return
      }
      case 'doc': {
        const d = cleanDoc(body.data)
        if (!d) return
        if (this.isHost && from !== opp) {
          if (this.room!.guest) { if (!this.ignored.has(from) && from !== this.room!.prev) { this.knock = { id: from, name: d.name }; this.emit() }; return }
          this.docs[from] = d
          this.setRoom({ guest: from })
          return
        }
        if (d.v > (this.docs[from]?.v ?? 0)) { this.docs[from] = d; this.changed() }
        return
      }
      case 'hb':
        // Un nouveau venu n'a pas encore la partie : on la lui renvoie, quel que soit son relais.
        if (this.isHost && from !== opp && !body.room) { this.push('room'); this.push('doc') }
        if (from !== opp) return
        this.oppSeen = Date.now(); this.oppAway = !!body.away; this.oppHasDoc = body.doc
        if (body.doc < (this.mine?.v ?? 0)) this.push('doc')
        if (this.isHost && body.room < this.room!.v) this.push('room')
        this.hostTurn(); this.emit()
        return
      case 'ping':
        if (this.isHost) this.live({ k: 'pong', to: from, t: body.t, h: Date.now() })
        return
      case 'pong': {
        if (from !== this.hostId || body.to !== this.self.id) return
        const now = Date.now(), rtt = now - body.t
        if (!(rtt >= 0 && rtt < 5000) || typeof body.h !== 'number') return
        this.samples = [...this.samples, { rtt, off: body.h - (body.t + now) / 2 }].slice(-12)
        this.offset = this.samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)).off
        this.save()
        return
      }
      case 're':
        if (from !== opp || this.liveIds.has(body.id) || !REACTIONS[body.i]) return
        this.liveIds.add(body.id); this.onReaction(body.i)
    }
  }

  private changed() {
    const r = this.room, d = this.mine
    if (r && d) {
      if (d.round < r.round) this.edit({ ...blank(d, r.round), ready: true })
      // Place reprise depuis un autre navigateur : on récupère les séries déjà faites.
      const old = r.prev && r.guest === this.self.id ? this.docs[r.prev] : null
      if (old && !d.sets.length && old.sets.length && old.round === r.round) this.edit({ ...d, sets: old.sets, ready: old.ready, paused: null })
    }
    this.save(); this.hostTurn(); this.emit()
  }
  private setRoom(p: Partial<Room>) { this.room = { ...this.room!, ...p, v: this.room!.v + 1 }; this.push('room'); this.changed() }
  private edit(d: Doc) { this.docs[this.self.id] = { ...d, v: (this.mine?.v ?? 0) + 1 }; this.push('doc') }
  private patch(p: Partial<Doc>) {
    const d = inRound(this.mine, this.room)
    if (d) { this.edit({ ...d, ...p }); this.changed() }
  }

  /** Décisions qui n'appartiennent qu'au créateur : départ et revanche. */
  private hostTurn() {
    const r = this.room, a = inRound(this.mine, r), b = r?.guest ? inRound(this.docs[r.guest] ?? null, r) : null
    if (!this.isHost || !r || !a || !b) return
    if (!r.startAt) { if (a.ready && b.ready) this.setRoom({ startAt: this.now() + 5000 }); return }
    const { phase, winner } = judge(r, a, b, this.now())
    if (phase === 'done' && a.rematch && b.rematch) {
      const w = winner === 'a' ? r.host : winner === 'b' ? r.guest! : null
      this.setRoom({ round: r.round + 1, startAt: this.now() + 5000, wins: w ? { ...r.wins, [w]: (r.wins[w] ?? 0) + 1 } : r.wins })
    }
  }

  // ---------- actions du joueur ----------
  join(p: Profile, start = true) {
    this.docs[this.self.id] = { v: (this.mine?.v ?? 0) + 1, round: this.room?.round ?? 1, name: p.name, color: p.color, ready: false, sets: [], paused: null, quit: null, rematch: false }
    if (start) { this.push('doc'); this.changed(); this.beat() }
  }
  setReady(ready: boolean) { this.patch({ ready }) }
  add(n: number, open = false): number {
    const d = inRound(this.mine, this.room)!, i = d.v + 1
    this.patch({ sets: [...d.sets, { i, n, t: this.tick(d), ...(open ? { o: 1 as const } : {}) }], paused: null })
    return i
  }
  /** Série caméra : n répétitions jusqu'ici ; close = série terminée. */
  setSerie(i: number, n: number, close = false) {
    const d = inRound(this.mine, this.room)!
    this.patch({ sets: d.sets.flatMap(s => (s.i !== i ? [s] : n < 1 ? [] : [{ i, n, t: n > s.n ? this.now() : s.t, ...(close ? {} : { o: 1 as const }) }])) })
  }
  private tick(d: Doc) { return Math.max(Math.round(this.now()), (d.sets.at(-1)?.t ?? 0) + 1) }
  undo() { const d = inRound(this.mine, this.room); if (d?.sets.length) this.patch({ sets: d.sets.slice(0, -1) }) }
  pause(on: boolean) { this.patch({ paused: on ? this.now() : null }) }
  quit() { this.patch({ quit: this.now(), paused: null }) }
  rematch() { this.patch({ rematch: true }) }
  react(i: number) {
    if (Date.now() - this.lastReact < 700) return false
    this.lastReact = Date.now(); this.live({ k: 're', i, id: newSecret() }); return true
  }
  answerKnock(yes: boolean) {
    const k = this.knock; this.knock = null
    if (!k) return
    if (yes) { this.oppSeen = 0; this.setRoom({ prev: this.room!.guest, guest: k.id }) } else this.ignored.add(k.id)
    this.emit()
  }
}
