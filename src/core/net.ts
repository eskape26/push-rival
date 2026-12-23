import mqtt, { type MqttClient } from 'mqtt'

// Deux relais publics indépendants, utilisés en même temps : si l'un tombe, l'autre suffit.
// HiveMQ conserve aussi le dernier état (7 jours) ; EMQX ne fait que le direct.
const RELAYS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt']
const KEEP = 7 * 24 * 3600

/** up : abonné ; ok : un message est réellement revenu (seule preuve que ça marche) */
type Conn = { url: string; c: MqttClient; up: boolean; ok: boolean; rx: number }

export class Net {
  private conns: Conn[] = []
  private dead = false
  constructor(private base: string, private onMsg: (payload: string) => void, private onUp: () => void, private onState: () => void) {
    this.conns = RELAYS.map(url => this.dial(url))
  }
  get up() { return this.conns.filter(c => c.ok).length }

  private dial(url: string): Conn {
    const c = mqtt.connect(url, { protocolVersion: 5, keepalive: 20, connectTimeout: 7000, reconnectPeriod: 1500, queueQoSZero: false, resubscribe: false })
    const conn: Conn = { url, c, up: false, ok: false, rx: Date.now() }
    c.on('connect', () => c.subscribe(this.base + '/#', { qos: 1 }, err => {
      if (err || this.dead) return
      conn.up = true; conn.rx = Date.now(); this.onUp()
      setTimeout(() => { if (conn.up && !conn.ok) this.renew(conn) }, 3000)
    }))
    c.on('close', () => { conn.up = conn.ok = false; this.onState() })
    c.on('error', () => {})
    c.on('message', (_t, m) => { conn.rx = Date.now(); if (!conn.ok) { conn.ok = true; this.onState() } this.onMsg(m.toString()) })
    return conn
  }

  /** Vrai dès qu'au moins un relais a accusé réception. */
  publish(topic: string, payload: string, keep: boolean): Promise<boolean> {
    const live = this.conns.filter(c => c.up)
    return Promise.any(live.map(({ c }) => new Promise<true>((ok, ko) => {
      setTimeout(ko, 3000)
      c.publish(`${this.base}/${topic}`, payload, keep ? { qos: 1, retain: true, properties: { messageExpiryInterval: KEEP } } : { qos: 0 }, e => (e ? ko(e) : ok(true)))
    }))).catch(() => false)
  }

  /** iOS coupe les connexions en veille sans prévenir : on repart à neuf. */
  redial(onlyStale = false) {
    if (this.dead) return
    // Nos propres battements nous reviennent toutes les 4 s : un silence = connexion morte.
    for (const conn of this.conns) if (!onlyStale || (conn.up && Date.now() - conn.rx > 10_000)) this.renew(conn)
  }
  private renew(conn: Conn) {
    if (this.dead || !this.conns.includes(conn)) return
    conn.up = conn.ok = false
    conn.c.removeAllListeners('close'); conn.c.removeAllListeners('message'); conn.c.end(true)
    this.conns = this.conns.map(c => (c === conn ? this.dial(conn.url) : c))
    this.onState()
  }
  close() { this.dead = true; this.conns.forEach(c => c.c.end(true)) }
}
