// Menü nach dem Markieren am Daumenmenü (Nils 2026-12-17): Es darf beim Scrollen und bei offener Tastatur nicht aus dem
// Bild rutschen und die markierte Stelle nicht verdecken. Gemessen im Browser mit dem Tauri-Nachbau (mock.mjs):
// Handy 390 und 320 px (Tastatur nachgestellt durch ein niedrigeres Fenster), PC mit der Pille oben, links, rechts und
// im Vollbild. Je Fall: Menü ganz sichtbar, Stelle frei, nach 2000 px Scrollen am selben Ort, kein seitliches
// Überlaufen, „Anlegen“ legt die Karte mit dem ersten Klick an. Ablauf wie ansehen.mjs (README.md hier).
//
// Aufruf: node tools/pruefung/andocken.mjs   Umgebung: URL, AUS, DATEN, PLAYWRIGHT wie bei ansehen.mjs
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { initSkript } from './mock.mjs'

const require = createRequire(import.meta.url)
function ladePlaywright() {
  for (const kandidat of [process.env.PLAYWRIGHT, 'playwright', '/opt/node-tools/node_modules/playwright']) {
    if (!kandidat) continue
    try { return require(kandidat) } catch {}
  }
  throw new Error('Playwright nicht gefunden: PLAYWRIGHT=<pfad zum Paket> setzen')
}
const { chromium } = ladePlaywright()
const URL = process.env.URL || 'http://localhost:1420/'
const AUS = path.resolve(process.env.AUS || 'ansehen')
mkdirSync(AUS, { recursive: true })
const SKRIPT = '#/sammeln/01JBEISPIEL0000000SKRIPET1/1'

// Läuft im Browser: Lage von Menü und Stelle
function miss() {
  const m = document.querySelector('.schwebe.andock')
  const s = document.querySelector('.andock-stelle')
  if (!m || !s) return null
  const r = (e) => { const b = e.getBoundingClientRect(); return { links: b.left, rechts: b.right, oben: b.top, unten: b.bottom } }
  const vv = window.visualViewport
  const leiste = [...document.querySelectorAll('.funktionsleiste')].find((f) => f.getBoundingClientRect().height > 0 && getComputedStyle(f).position === 'fixed' && innerWidth <= 720)
  return {
    menue: r(m),
    stelle: r(s),
    sicht: { oben: vv.offsetTop, unten: vv.offsetTop + vv.height, links: 0, rechts: vv.width },
    leisteOben: leiste ? leiste.getBoundingClientRect().top : null,
    fokus: document.activeElement?.classList.contains('frage-eingabe') ?? false,
    ueberlauf: document.documentElement.scrollWidth - innerWidth
  }
}

const ganzDrin = (a, s) => a.links >= s.links - 0.5 && a.rechts <= s.rechts + 0.5 && a.oben >= s.oben - 0.5 && a.unten <= s.unten + 0.5
const deckt = (a, b) => Math.min(a.rechts, b.rechts) - Math.max(a.links, b.links) > 0.5 && Math.min(a.unten, b.unten) - Math.max(a.oben, b.oben) > 0.5
const gleich = (a, b) => ['links', 'rechts', 'oben', 'unten'].every((k) => Math.abs(a[k] - b[k]) < 1)

function pruefe(name, z) {
  const fehler = []
  if (!z) return ['kein angedocktes Menü']
  if (!ganzDrin(z.menue, z.sicht)) fehler.push('Menü nicht ganz sichtbar')
  if (z.leisteOben !== null && z.menue.unten > z.leisteOben + 0.5) fehler.push('Menü hinter der Funktionsleiste')
  if (deckt(z.menue, z.stelle)) fehler.push('Menü verdeckt die Stelle')
  if (z.stelle.unten < z.sicht.oben || z.stelle.oben > z.sicht.unten) fehler.push('Stelle nicht im Bild')
  if (!z.fokus) fehler.push('Frage-Feld ohne Fokus')
  if (z.ueberlauf > 0) fehler.push(`seitlich ${z.ueberlauf} px über`)
  return fehler
}

const FAELLE = [
  { name: 'handy-390', geraet: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, tastatur: 430 },
  { name: 'handy-320', geraet: { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, tastatur: 330 },
  { name: 'pc-oben', geraet: { viewport: { width: 1366, height: 900 } }, lage: 'oben' },
  { name: 'pc-links', geraet: { viewport: { width: 1366, height: 900 } }, lage: 'links' },
  { name: 'pc-rechts', geraet: { viewport: { width: 1366, height: 900 } }, lage: 'rechts' },
  { name: 'pc-vollbild', geraet: { viewport: { width: 1366, height: 900 } }, lage: 'oben', vollbild: true },
  // Fenster einer angepinnten Seite (Lernen 1.15): am PC schwebend, am Handy Blatt von unten
  { name: 'pin-pc', geraet: { viewport: { width: 1366, height: 900 } }, lage: 'oben', pin: true },
  { name: 'pin-handy', geraet: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, pin: true, tastatur: 430 }
]

const browser = await chromium.launch()
const ergebnis = {}
let schlecht = 0
for (const f of FAELLE) {
  for (const schema of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...f.geraet, colorScheme: schema, locale: 'de-DE' })
    await ctx.addInitScript(initSkript({ konflikt: false, aktualisierung: false }))
    await ctx.addInitScript((l) => { localStorage.setItem('rl-werkzeugleiste', l); localStorage.setItem('rl-markierart', 'lernkarte') }, f.lage ?? 'oben')
    const page = await ctx.newPage()
    const konsole = []
    page.on('console', (m) => { if (m.type() === 'error') konsole.push(m.text().slice(0, 200)) })
    page.on('pageerror', (e) => konsole.push('pageerror ' + e.message))
    let x0, y0, breite
    if (f.pin) {
      await page.goto(URL + '#/uebersicht')
      await page.waitForTimeout(2500)
      await page.locator('.pin-chip, [class*="pin"] button').first().click()
      await page.waitForTimeout(2000)
      const fenster = page.locator('.pin-fenster')
      await fenster.getByRole('button', { name: 'Lernkarte' }).click()
      const fb = await fenster.boundingBox()
      x0 = fb.x + 60
      y0 = f.lage ? fb.y + fb.height - 90 : 640
      breite = 160
    } else {
      await page.goto(URL + SKRIPT)
      await page.waitForTimeout(2500)
      if (f.vollbild) {
        await page.getByRole('button', { name: /Vollbild/ }).click()
        await page.waitForTimeout(500)
      }
      // Handy: ein Knopf Markieren (die Art steht schon auf Lernkarte), PC: die Art Lernkarte in der Pille
      await page.locator(`.funktionsleiste [data-fn="${f.lage ? 'art-lernkarte' : 'markieren'}"]`).click()
      // Rechteck weit unten auf der ersten Seite: dort, wo das Menü am Handy hinkommt
      const s = await page.locator('.pdf-seite').first().boundingBox()
      const vh = f.geraet.viewport.height
      x0 = s.x + s.width * 0.15
      y0 = Math.min(s.y + s.height - 40, vh - (f.lage ? 300 : 140))
      breite = s.width * 0.4
    }
    await page.mouse.move(x0, y0)
    await page.mouse.down()
    await page.mouse.move(x0 + breite, y0 + 30, { steps: 8 })
    await page.mouse.up()
    await page.waitForTimeout(400)
    const fall = {}
    fall.offen = await page.evaluate(miss)
    await page.screenshot({ path: path.join(AUS, `andocken-${f.name}-${schema === 'light' ? 'hell' : 'dunkel'}.png`) })
    const fehler = pruefe(f.name, fall.offen).map((t) => `offen: ${t}`)
    if (f.tastatur) {
      // Tastatur nachgestellt: der sichtbare Teil schrumpft; Menü über ihr, Stelle wieder frei
      await page.setViewportSize({ width: f.geraet.viewport.width, height: f.tastatur })
      await page.waitForTimeout(500)
      fall.tastatur = await page.evaluate(miss)
      fehler.push(...pruefe(f.name, fall.tastatur).map((t) => `Tastatur: ${t}`))
      await page.screenshot({ path: path.join(AUS, `andocken-${f.name}-tastatur-${schema === 'light' ? 'hell' : 'dunkel'}.png`) })
      await page.setViewportSize(f.geraet.viewport)
      await page.waitForTimeout(300)
    }
    await page.mouse.move(x0, f.pin ? y0 - 200 : 100)
    const vorher = await page.evaluate(miss)
    await page.mouse.wheel(0, 2000)
    await page.waitForTimeout(400)
    const gescrollt = await page.evaluate(miss)
    fall.gescrollt = gescrollt
    if (!gescrollt || !vorher || !gleich(gescrollt.menue, vorher.menue)) fehler.push('Menü wandert beim Scrollen')
    await page.locator('.schwebe.andock').getByRole('button', { name: 'Anlegen' }).click()
    await page.waitForTimeout(400)
    const zu = await page.locator('.schwebe.andock').count()
    const gemeldet = await page.getByText('Lernkarte angelegt').count()
    if (zu || !gemeldet) fehler.push('„Anlegen“ hat nicht beim ersten Klick angelegt')
    if (konsole.length) fehler.push(...konsole.map((k) => `Konsole: ${k}`))
    if (fehler.length) schlecht++
    ergebnis[`${f.name}|${schema}`] = { ...fall, fehler }
    console.log(`${f.name} ${schema}:`, fehler.length ? fehler.join('; ') : 'in Ordnung')
    await ctx.close()
  }
}
writeFileSync(path.join(AUS, 'andocken.json'), JSON.stringify(ergebnis, null, 1))
await browser.close()
console.log(schlecht ? `${schlecht} Fälle mit Fehlern` : 'alle Fälle in Ordnung', '→', AUS)
process.exitCode = schlecht ? 1 : 0
