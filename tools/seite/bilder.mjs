// Bilder der Startseite (site/img) aus der echten Oberfläche mit erfundenen Beispieldaten, ohne Update-Hinweis
// und ohne Konfliktkopie. Handschrift zeichnet handschrift.mjs mit der Maus, wie ein Stift sie zeichnen würde.
// Ablauf wie tools/pruefung (README dort): Beispieldaten anlegen, Vite starten, dann
//   node tools/seite/bilder.mjs
// Umgebung: URL (Standard http://localhost:1420/), DATEN, PLAYWRIGHT wie in tools/pruefung.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { initSkript } from '../pruefung/mock.mjs'
import { text, zeichne } from './handschrift.mjs'

const require = createRequire(import.meta.url)
function ladePlaywright() {
  for (const k of [process.env.PLAYWRIGHT, 'playwright', '/opt/node-tools/node_modules/playwright']) {
    if (!k) continue
    try { return require(k) } catch {}
  }
  throw new Error('Playwright nicht gefunden: PLAYWRIGHT=<pfad zum Paket> setzen')
}
const { chromium } = ladePlaywright()
const URL = process.env.URL || 'http://localhost:1420/'
const AUS = path.resolve('site/img')
mkdirSync(AUS, { recursive: true })
const SKRIPT = '#/sammeln/01JBEISPIEL0000000SKRIPET1/1'
const PC = { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1.5 }
const HANDY = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }

const browser = await chromium.launch()
let fehler = 0
async function seite(geraet, hash) {
  const ctx = await browser.newContext({ ...geraet, colorScheme: 'light', locale: 'de-DE' })
  await ctx.addInitScript(initSkript({ konflikt: false, aktualisierung: false }))
  const p = await ctx.newPage()
  p.on('pageerror', (e) => { fehler++; console.error('Fehler auf der Seite:', e.message) })
  await p.goto(URL + hash)
  await p.waitForTimeout(hash === SKRIPT ? 3000 : 1500)
  return p
}
async function bild(p, name, clip) {
  await p.waitForTimeout(1200) // „speichert …“ soll zu „gesichert“ werden
  await p.screenshot({ path: path.join(AUS, name), type: 'jpeg', quality: 84, clip })
  // kleine Fassung in CSS-Pixeln für schmale Bildschirme (srcset in site/index.html)
  await p.screenshot({ path: path.join(AUS, name.replace('.jpg', '-klein.jpg')), type: 'jpeg', quality: 80, clip, scale: 'css' })
  console.log('geschrieben', name)
  await p.context().close()
}

// 1. Skript und Notizbuch nebeneinander, im Buch eine Formel und eine Skizze
{
  const p = await seite(PC, SKRIPT)
  await p.getByRole('button', { name: '+ Buch', exact: true }).click()
  await p.getByText('+ Neues Buch …').click()
  await p.getByPlaceholder(/Übungen Kapitel/).fill('Übungen Kapitel 2')
  await p.getByRole('button', { name: 'Anlegen' }).click()
  await p.waitForTimeout(1500)
  const X = 905, Y = 190
  await zeichne(p, [...text('U = W / Q', X, Y, 30), [[X - 4, Y + 44], [X + 200, Y + 42]]])
  await zeichne(p, text('1 V = 1 J / C', X, Y + 80, 26))
  const L = X + 10, T = Y + 190, R = X + 300, B = Y + 330
  await zeichne(p, [
    [[L + 100, T], [L, T], [L, B], [R, B], [R, T + 92], [R + 10, T + 84], [R - 10, T + 72], [R + 10, T + 60], [R - 10, T + 48], [R, T + 40], [R, T], [L + 112, T]],
    [[L + 100, T - 16], [L + 100, T + 16]], [[L + 112, T - 8], [L + 112, T + 8]]
  ])
  await zeichne(p, [...text('U', L + 92, T - 52, 22), [[R + 26, T + 30], [R + 26, T + 105]], [[R + 20, T + 95], [R + 26, T + 107], [R + 32, T + 95]]])
  // Vorschaubild für Links (Open Graph, 1200 × 630)
  await p.waitForTimeout(1200)
  await p.screenshot({ path: path.join(AUS, 'vorschau.jpg'), type: 'jpeg', quality: 84, scale: 'css', clip: { x: 166, y: 0, width: 1200, height: 630 } })
  await bild(p, 'skript-buch-pc.jpg', { x: 0, y: 0, width: 1366, height: 660 })
}

// 2. Lernkarte mit eigener Antwort neben der Lösung
{
  const p = await seite(PC, '#/lernen')
  for (let i = 0; i < 8 && !/quadratischen/.test(await p.locator('main').innerText()); i++) {
    await p.getByRole('button', { name: 'Lösung prüfen' }).click()
    await p.getByRole('button', { name: /^Gut/ }).first().click()
    await p.waitForTimeout(500)
  }
  await zeichne(p, [...text('x = -p/2 ±', 360, 385, 34), ...text('√p²/4 - q', 360, 470, 34)])
  await p.getByRole('button', { name: 'Lösung prüfen' }).click()
  await bild(p, 'lernkarte-pc.jpg', { x: 120, y: 100, width: 1126, height: 560 })
}

// 3. Suche im Tafelwerk
{
  const p = await seite(PC, '#/nutzen/tafelwerk/01JBEXSPE0000TAFE000000001')
  await p.getByPlaceholder(/Im Tafelwerk suchen/).fill('Feld')
  await bild(p, 'tafelwerk-pc.jpg', { x: 80, y: 60, width: 1206, height: 600 })
}

// 4.–6. Handy: Skript mit Markierungen, Modul mit Lernplan, Heute
for (const [hash, name, oben] of [[SKRIPT, 'skript-handy.jpg', 0], ['#/sammeln/modul/01JBEISPIEL0000MODULET1001', 'modul-handy.jpg', 52], ['#/uebersicht', 'heute-handy.jpg', 0]]) {
  const p = await seite(HANDY, hash)
  await bild(p, name, { x: 0, y: oben, width: 390, height: 780 - oben })
}

await browser.close()
if (fehler) { console.error(`${fehler} Fehler auf der Seite`); process.exit(1) }
