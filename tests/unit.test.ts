import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makeBox, makeMe, newSecret, parseCode } from '../src/core/crypto.ts'
import { cleanDoc, type Doc, GRACE, judge, leadChanges, milestones, type Room } from '../src/core/game.ts'
import { makeCounter, type Pt } from '../src/core/reps.ts'

const doc = (sets: [number, number][], p: Partial<Doc> = {}): Doc => ({ v: 1, round: 1, name: 'x', color: 'red', ready: true, sets: sets.map(([n, t], i) => ({ i, n, t })), paused: null, quit: null, rematch: false, ...p })
const room = (p: Partial<Room> = {}): Room => ({ v: 1, host: 'h', guest: 'g', prev: null, goal: 300, mode: 'duel', dur: 60, round: 1, startAt: 1000, wins: {}, ...p })

test('duel : le premier à atteindre 300 gagne, même si l’autre finit ensuite avec plus', () => {
  const r = judge(room(), doc([[150, 2000], [150, 5000]]), doc([[299, 2000], [30, 5001]]), 9000)
  assert.deepEqual([r.phase, r.winner, r.endAt], ['done', 'a', 5000])
  assert.equal(judge(room(), doc([[299, 2000]]), doc([[299, 2000]]), 9000).phase, 'live')
  assert.equal(judge(room(), doc([[300, 5000]]), doc([[300, 5000]]), 9000).winner, 'draw')
})
test('abandon : l’adversaire gagne ; abandonner après avoir gagné ne change rien', () => {
  assert.equal(judge(room(), doc([], { quit: 3000 }), doc([]), 9000).winner, 'b')
  assert.equal(judge(room(), doc([[300, 2000]], { quit: 3000 }), doc([]), 9000).winner, 'a')
})
test('départ, coop et time attack', () => {
  assert.equal(judge(room(), doc([]), doc([]), 500).phase, 'countdown')
  assert.equal(judge(room({ mode: 'coop', goal: 600 }), doc([[400, 2000]]), doc([[200, 3000]]), 9000).winner, 'both')
  const t = room({ mode: 'time', dur: 60 })
  assert.equal(judge(t, doc([[40, 2000]]), doc([[50, 3000]]), 61_000 + GRACE - 1).phase, 'live')
  assert.equal(judge(t, doc([[40, 2000]]), doc([[50, 3000]]), 61_000 + GRACE).winner, 'b')
})
test('paliers de 300 et changements de leader', () => {
  assert.deepEqual(milestones(300).map(m => m.at), [50, 100, 150, 200, 250, 300])
  assert.equal(leadChanges(doc([[10, 1], [20, 3]]).sets, doc([[15, 2], [20, 4]]).sets), 3)
})
test('données réseau invalides refusées', () => {
  assert.ok(cleanDoc(doc([[10, 5]])))
  for (const n of [-5, 1.5, 5000, '10', NaN]) assert.equal(cleanDoc({ ...doc([]), sets: [{ i: 1, n, t: 5 }] }), null)
})
test('chiffrement : lisible avec le lien, illisible sans, signature infalsifiable', async () => {
  const s = newSecret(), a = await makeMe(), b = await makeMe()
  const boxA = await makeBox(s, a), boxB = await makeBox(s, b), out = await makeBox(newSecret(), b)
  const msg = await boxA.seal({ k: 'doc', n: 1 })
  assert.deepEqual(await boxB.open(msg), { from: a.id, body: { k: 'doc', n: 1 } })
  assert.equal(await out.open(msg), null)
  // b se fait passer pour a : clé publique de a, signature de b
  const forged = await (await makeBox(s, { ...b, pub: a.pub })).seal({ k: 'doc', n: 999 })
  assert.equal(await boxA.open(forged), null)
  assert.equal(parseCode('https://x.io/app/#' + s + a.id)?.hostId, a.id)
  assert.equal(parseCode('nimporte quoi'), null)
})

// h : hauteur de l'épaule au-dessus de la main (1 = bras tendus). move : ce qui bouge.
const pose = (h: number, move: 'épaule' | 'main' = 'épaule', visibility = 0.9): Pt[] => {
  const p: Pt[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility }))
  for (const [s, e, w] of [[11, 13, 15], [12, 14, 16]]) { p[w].y = move === 'épaule' ? 0.8 : 0.4 + 0.4 * h; p[s].y = move === 'épaule' ? 0.8 - 0.4 * h : 0.4; p[e].y = (p[s].y + p[w].y) / 2 }
  return p
}
const play = (hs: number[], move?: 'épaule' | 'main', dt = 66) => { const c = makeCounter(); return hs.filter((h, i) => c(pose(h, move), i * dt).counted).length }
const cycle = (lo: number, k = 24) => Array.from({ length: k }, (_, i) => 1 - (1 - lo) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / k)))
const flat = (n: number) => Array(n).fill(1)
test('caméra : cycles complets seulement, pas de doublon', () => {
  assert.equal(play([...flat(8), ...Array(10).fill(cycle(0.4)).flat(), ...flat(5)]), 10)
  assert.equal(play([...flat(8), ...Array(10).fill(cycle(0.4)).flat().map((h, i) => h + 0.04 * Math.sin(i * 7)), ...flat(5)]), 10, 'mesure tremblante')
  assert.equal(play([...flat(8), ...Array(5).fill(cycle(0.75)).flat()]), 0, 'demi-pompes')
  assert.equal(play([...flat(8), ...Array(5).fill(cycle(0.3)).flat()], 'main'), 0, 'debout, bras agités')
  assert.equal(play([...cycle(0.3).slice(12), ...flat(8)]), 0, 'commence en bas : cycle incomplet')
  assert.equal(makeCounter()(pose(1, 'épaule', 0.1), 0).ok, false)
  // Bras caché 300 ms au point bas de chaque pompe : on compte quand même. Disparu 2 s : on repart de zéro.
  const c = makeCounter(), hs = [...flat(8), ...Array(6).fill(cycle(0.4)).flat(), ...flat(5)]
  assert.equal(hs.filter((h, i) => c(i > 8 && Math.abs(((i - 8) % 24) - 12) < 3 ? undefined : pose(h), i * 66).counted).length, 6)
  assert.equal(c(undefined, 60_000).ok, false)
})
