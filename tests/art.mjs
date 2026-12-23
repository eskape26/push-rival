// Régénère l'icône et l'image d'aperçu du lien : npx vite preview, puis node tests/art.mjs
import { chromium } from 'playwright'
const b = await chromium.launch(), p = await b.newPage(); await p.goto('http://localhost:4173/'); await p.evaluate(() => document.fonts.ready)
const shot = async (w, h, html, path) => { await p.setViewportSize({ width: w, height: h }); await p.evaluate(h => { document.body.innerHTML = h }, html); await p.waitForTimeout(400); await p.screenshot({ path }) }
const bg = 'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:radial-gradient(70% 90% at 0 50%,#ff2b4566,transparent),radial-gradient(70% 90% at 100% 50%,#2e86ff66,transparent),#050507'
const bar = s => `<i style="display:inline-block;width:${s * .09}px;height:${s * .95}px;background:#fff;transform:skewX(-14deg);margin:0 ${s * .13}px"></i>`
await shot(1200, 630, `<div style="${bg}"><div class="sport" style="font-size:250px;display:flex;align-items:center"><span style="color:#ff2b45">PUSH</span>${bar(250)}<span style="color:#2e86ff">RIVAL</span></div><div class="lab" style="font-size:52px;margin-top:36px">One goal. Two rivals.</div></div>`, 'public/og.png')
await shot(512, 512, `<div style="${bg}"><div class="sport" style="font-size:330px;display:flex;align-items:center"><span style="color:#ff2b45">P</span>${bar(300)}<span style="color:#2e86ff">R</span></div></div>`, 'public/icon.png')
await b.close()
