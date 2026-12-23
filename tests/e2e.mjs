// Deux joueurs réels, navigateurs isolés, vrais relais. Usage : node tests/e2e.mjs <scénario> [url]
import assert from 'node:assert/strict'
import { chromium, devices, webkit } from 'playwright'

const [name, URL = 'http://localhost:4173/'] = process.argv.slice(2)
const out = 'tests/out/', errors = []
const phone = { ...devices['iPhone 13'], defaultBrowserType: undefined, locale: 'fr-FR' }
const log = (...a) => console.log(`[${name}]`, ...a)
const open = []
async function player(type, { block, args = [], ctx = {} } = {}) {
  const b = await type.launch({ args }); open.push(b)
  const c = await b.newContext({ ...phone, ...ctx }); c.setDefaultTimeout(20000)
  const net = { cut: false, socks: new Set() }
  await c.routeWebSocket(/mqtt/, ws => {
    if (net.cut || (block && ws.url().includes(block))) return ws.close()
    net.socks.add(ws); ws.connectToServer()
  })
  const p = await c.newPage(); p.net = net; p.ctx = c
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_|INFO:|Content Security Policy|OpenGL|gl_context/.test(m.text())) errors.push(m.text()) })
  return p
}
const score = (p, who) => p.getByTestId(who).locator('.sport').first()
const see = async (p, who, n) => { const t = Date.now(); await p.waitForFunction(([w, n]) => document.querySelector(`[data-testid=${w}] .sport`)?.textContent === String(n), [who, n], { timeout: 20000, polling: 20 }); return Date.now() - t }
const btn = (p, n) => p.getByRole('button', { name: n, exact: true })
const add = async (p, n) => { await btn(p, '+' + n).click(); await p.waitForTimeout(320) }
async function start(a, b, { mode = 'Duel', goal, min } = {}) {
  await a.goto(URL); await a.getByLabel('Pseudo').fill('Max')
  if (mode !== 'Duel') await a.getByRole('radio', { name: mode, exact: true }).click()
  if (goal) await a.getByLabel('Objectif libre').fill(String(goal))
  await btn(a, 'Créer un duel').click(); await a.waitForURL(/#[0-9a-f]{56}$/)
  const link = a.url()
  await b.goto(link); await b.getByRole('heading', { name: 'Max' }).waitFor(); await b.getByLabel('Pseudo').fill('Karim')
  await btn(b, 'Relever le défi').click()
  await a.getByText('Karim').first().waitFor()
  return link
}
async function go(a, b) {
  await btn(a, 'Je suis prêt').click(); await btn(b, 'Je suis prêt').click()
  await Promise.all([a, b].map(p => p.getByText('GO !').waitFor()))
  await a.waitForTimeout(1000)
}

const scenarios = {
  async partie() {
    const a = await player(chromium), b = await player(webkit)
    await a.goto(URL); await a.waitForTimeout(600); await a.screenshot({ path: out + '1-accueil.png', fullPage: true })
    const link = await start(a, b)
    log('invité rejoint par le lien'); await a.screenshot({ path: out + '2-salle.png' })
    const c = await player(chromium); await c.goto(link); await c.getByLabel('Pseudo').fill('Intrus'); await btn(c, 'Relever le défi').click()
    await c.getByText('déjà deux joueurs').waitFor(); await a.getByText('« Intrus »').waitFor(); await btn(a, 'Refuser').click(); await c.ctx.close(); log('3e joueur bloqué')
    await a.waitForTimeout(500)
    await btn(a, 'Je suis prêt').click(); await btn(b, 'Je suis prêt').click()
    const g = await Promise.all([a, b].map(async p => { await p.getByText('GO !').waitFor(); return Date.now() }))
    log('écart du GO entre les deux écrans :', Math.abs(g[0] - g[1]), 'ms')
    await a.waitForTimeout(1000)
    const lat = []
    for (const [p, q, n, sum] of [[a, b, 30, 30], [b, a, 25, 25], [a, b, 20, 50], [b, a, 30, 55], [a, b, 25, 75]]) { await btn(p, '+' + n).click(); lat.push(await see(q, 'opp', sum)) ; await p.waitForTimeout(1300) }
    log('délai d’affichage chez l’adversaire (animation de 500 ms comprise) :', lat.join(', '), 'ms')
    await Promise.all([btn(a, '+10').click(), btn(b, '+15').click()])
    await Promise.all([see(a, 'me', 85), see(a, 'opp', 70), see(b, 'me', 70), see(b, 'opp', 85)]); log('actions simultanées : 85/70 des deux côtés')
    await a.waitForTimeout(1300)
    await btn(a, '+10').dblclick(); await see(b, 'opp', 95); await a.waitForTimeout(700); assert.equal(await score(a, 'me').textContent(), '95'); log('double appui : une seule série comptée')
    await btn(a, 'Annuler').click(); await see(b, 'opp', 85); log('annulation propagée')
    await btn(b, 'Réagir').click(); await btn(b, '👑').click(); await a.getByText('👑', { exact: true }).first().waitFor(); await b.mouse.click(180, 60); log('réaction reçue')
    await a.waitForTimeout(3500); await a.screenshot({ path: out + '3-duel.png' }); await b.waitForTimeout(400); await b.screenshot({ path: out + '4-duel-invite.png' })
    await b.reload(); await see(b, 'me', 70); await see(b, 'opp', 85); log('actualisation : partie conservée')
    for (const n of [30, 25, 30, 25, 30, 25, 30]) await add(a, n)
    await see(b, 'opp', 280); await add(b, 30)
    await add(a, 20)
    await b.getByTestId('result').waitFor(); assert.equal(await a.getByTestId('result').textContent(), 'Victoire'); assert.equal(await b.getByTestId('result').textContent(), 'Max gagne')
    assert.equal(await a.getByTestId('final-time').textContent(), await b.getByTestId('final-time').textContent()); log('gagnant identique et même temps final', await a.getByTestId('final-time').textContent())
    await a.waitForTimeout(1800); await a.screenshot({ path: out + '5-fin.png', fullPage: true }); await b.screenshot({ path: out + '6-fin-invite.png' })
    const dl = a.waitForEvent('download'); await btn(a, 'Télécharger').click(); await (await dl).saveAs(out + '7-story.png')
    await btn(b, 'Terminer mes 300').click(); for (const n of [30, 25, 30, 25, 30, 25, 30]) await add(b, n); await add(b, 5); await b.getByTestId('result').waitFor(); assert.equal(await b.getByTestId('result').textContent(), 'Max gagne'); log('le perdant termine ses 300, le gagnant ne change pas')
    await btn(b, 'Revanche').click(); await btn(a, 'Accepter la revanche').click()
    await Promise.all([a, b].map(p => p.getByText('GO !').waitFor())); await see(a, 'me', 0); await see(b, 'opp', 0); await a.waitForTimeout(900); await add(b, 10); await see(a, 'opp', 10); log('revanche lancée, scores à zéro')
  },
  async 'relais-hivemq-coupe'() { await outage('hivemq') },
  async 'relais-emqx-coupe'() { await outage('emqx') },
  async coupure() {
    const a = await player(chromium), b = await player(webkit), link = await start(a, b, { goal: 100 }); await go(a, b)
    await add(b, 20); await see(a, 'opp', 20)
    b.net.cut = true; for (const w of b.net.socks) w.close(); b.net.socks.clear()
    await b.getByText('Reconnexion…').waitFor(); await add(b, 10); await add(a, 25); await see(b, 'me', 30)
    await a.getByText('Hors ligne').waitFor(); assert.equal(await score(a, 'opp').textContent(), '20'); await b.waitForTimeout(500)
    b.net.cut = false; const t = Date.now(); await see(a, 'opp', 30); await see(b, 'opp', 25); log('hors ligne puis retour : tout rattrapé en', Date.now() - t, 'ms')
    // Snapchat -> Safari : même personne, autre navigateur, stockage vide
    await b.ctx.close(); const c = await player(webkit); await c.goto(link); await c.getByLabel('Pseudo').fill('Karim'); await btn(c, 'Relever le défi').click()
    await btn(a, 'C’est bien mon rival').click(); await see(c, 'me', 30); await add(c, 5); await see(a, 'opp', 35); log('changement de navigateur : place et score récupérés')
    await btn(c, 'Menu').click(); await btn(c, 'Abandonner').click(); await c.getByText('Abandonner ?').waitFor(); await btn(c, 'Abandonner').last().click()
    await a.getByTestId('result').waitFor(); assert.equal(await a.getByTestId('result').textContent(), 'Victoire'); log('abandon : victoire de l’adversaire')
  },
  async coop() {
    const a = await player(chromium), b = await player(webkit); await start(a, b, { mode: 'Coop', goal: 30 }); await go(a, b)
    await add(a, 30); await see(b, 'opp', 30); await b.getByText('Ensemble 30 / 60').waitFor(); await b.waitForTimeout(2500); await b.screenshot({ path: out + '8-coop.png' }); await add(b, 30)
    await Promise.all([a, b].map(p => p.getByText('Objectif atteint').first().waitFor())); await Promise.all([a, b].map(p => p.getByTestId('result').waitFor())); log('coop : objectif commun atteint chez les deux')
  },
  async time() {
    const c = await player(chromium), d = await player(webkit)
    for (const p of [c, d]) await p.clock.install()
    await start(c, d, { mode: 'Time attack' }); await btn(c, 'Je suis prêt').click(); await btn(d, 'Je suis prêt').click()
    await Promise.all([c, d].map(p => p.getByTestId('clock').getByText('10:00').or(p.getByText(/^09:5\d$/)).first().waitFor())); await c.waitForTimeout(5500)
    await add(c, 25); await add(d, 30); await see(c, 'opp', 30); await c.screenshot({ path: out + '9-time.png' })
    await Promise.all([c, d].map(p => p.clock.fastForward(601_000))); await c.getByText(/Saisis ta dernière série/).waitFor(); await add(c, 10); await see(c, 'me', 35)
    await c.getByTestId('result').waitFor(); assert.equal(await c.getByTestId('result').textContent(), 'Victoire'); log('time attack : série saisie au gong comptée, gagnant correct')
  },
  async camera() {
    const args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(process.env.CLIP ? ['--use-file-for-fake-video-capture=' + process.env.CLIP] : [])]
    const a = await player(chromium, { args }), b = await player(webkit); await start(a, b); await go(a, b)
    const ext = []; a.on('requestfinished', r => { if (!r.url().startsWith(URL) && /^http/.test(r.url())) ext.push(r.url()) })
    await btn(a, 'Caméra').click(); await a.getByTestId('cam-hint').getByText(/cadre|visibles|position|Tends|Descends|Remonte/).waitFor({ timeout: 40000 }); log('détecteur chargé :', await a.getByTestId('cam-hint').textContent())
    if (process.env.CLIP) { for (let i = 0; i < 12; i++) { await a.waitForTimeout(2500); log(await a.getByTestId('cam-count').textContent(), '|', await a.getByTestId('cam-hint').textContent()); if (i === 5) await a.screenshot({ path: out + '10-camera-clip.png' }) } }
    const base = Number(await a.getByTestId('cam-count').textContent())
    await btn(a, 'Ajouter une pompe').click(); await btn(a, 'Ajouter une pompe').click(); await a.waitForTimeout(300); await a.screenshot({ path: out + '10-camera.png' })
    if (!process.env.CLIP) { await see(b, 'opp', 2); await btn(a, 'Retirer une pompe').click(); await see(b, 'opp', 1) }
    await btn(a, 'Terminer la série').click(); await b.getByText(/vient de terminer une série de|prend la tête/).first().waitFor(); log('correction manuelle et envoi en direct OK, départ', base, '; requêtes externes :', ext.length)
    assert.equal(ext.length, 0)
  },
}
async function outage(block) {
  const a = await player(chromium, { block }), b = await player(webkit, { block }); await start(a, b); await go(a, b)
  await add(a, 30); await add(b, 25); await see(b, 'opp', 30); await see(a, 'opp', 25); await b.reload(); await see(b, 'opp', 30); await see(b, 'me', 25); log('partie jouable sans', block)
}
const t0 = Date.now()
try { await scenarios[name](); assert.deepEqual(errors, []); log('RÉUSSI en', Math.round((Date.now() - t0) / 1000), 's') }
catch (e) { log('ÉCHEC', e.message.slice(0, 700), e.stack.match(/e2e\.mjs:\d+/g)?.join(' '), errors); let i = 0; for (const b of open) for (const c of b.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${out}echec-${name}-${i++}.png` }).catch(() => {}); process.exitCode = 1 }
await Promise.all(open.map(b => b.close())); process.exit()
