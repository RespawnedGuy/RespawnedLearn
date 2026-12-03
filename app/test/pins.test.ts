// @vitest-environment happy-dom
// Angepinnte Seiten (Vertrag Lernen 1.15) gegen den echten Speicher: anpinnen, lösen mit Rückgängig, umbenennen,
// Sync auf ein zweites Gerät und gleichzeitiges Anpinnen auf zwei Geräten ohne Konfliktfrage.
import { afterEach, describe, expect, it } from 'vitest'
import { Bestand, liesPins, pfade, pinsText } from '@rl/kern'
import { Speicher } from '../../packages/oberflaeche/src/daten/speicher'
import { Platte, ablageImSpeicher } from '../../packages/oberflaeche/src/daten/ablageImSpeicher'
import { benennePinIn, loesePinMitMeldung, pinneSeite, pinsIn } from '../src/pinsDaten'

const offen: Speicher[] = []
afterEach(async () => {
  for (const s of offen.splice(0)) await s.schliesse()
})

const warte = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function bis(f: () => boolean) {
  for (let i = 0; i < 300 && !f(); i++) await warte(10)
  expect(f()).toBe(true)
}

const SKRIPT = '01JTESTSKR1PT000000000000A'
const BUCH = '01JTESTBVCH0000000000000B0'

async function geraet(p: Platte) {
  const s = new Speicher({ ablage: ablageImSpeicher(p, { stumm: true, abfrageMs: 20 }), wartezeit: 10 })
  await s.oeffne()
  offen.push(s)
  return s
}
const bestandVon = (s: Speicher) => new Bestand(s.alleTexte())
const ids = (s: Speicher) => pinsIn(bestandVon(s)).map((p) => `${p.quelle}:${p.seite}`)

/** Meldungen der App mitlesen (Text und Rückgängig) */
function meldungen() {
  const liste: { text: string; rueckgaengig?: () => void }[] = []
  addEventListener('rvx:meldung', (e) => liste.push((e as CustomEvent).detail))
  return liste
}

describe('Angepinnte Seiten im Datenordner', () => {
  it('anpinnen schreibt lernen/angepinnt.json, dieselbe Seite nur einmal', async () => {
    const p = new Platte()
    const s = await geraet(p)
    await pinneSeite(s, { quelle: SKRIPT, seite: 12, titel: 'ET2 Skript' })
    await pinneSeite(s, { quelle: SKRIPT, seite: 12, titel: 'ET2 Skript' })
    await pinneSeite(s, { quelle: BUCH, seite: 3, titel: 'Formeln' })
    await s.speichereAlles()
    const pins = liesPins(p.text(pfade.angepinnt()))!
    expect(pins.map((x) => [x.quelle, x.seite, x.name])).toEqual([
      [SKRIPT, 12, 'ET2 Skript S. 12'],
      [BUCH, 3, 'Formeln S. 3']
    ])
  })

  it('lösen nimmt den Pin heraus, Rückgängig legt ihn an dieselbe Stelle zurück; umbenennen ändert nur den Namen', async () => {
    const p = new Platte()
    const s = await geraet(p)
    for (const n of [1, 2, 3]) await pinneSeite(s, { quelle: SKRIPT, seite: n, titel: 'ET2' })
    const zweiter = pinsIn(bestandVon(s))[1]
    const m = meldungen()
    await loesePinMitMeldung(s, bestandVon(s), zweiter)
    expect(ids(s)).toEqual([`${SKRIPT}:1`, `${SKRIPT}:3`])
    const r = m.find((x) => x.rueckgaengig)
    expect(r?.text).toMatch(/gelöst/)
    r!.rueckgaengig!()
    await bis(() => ids(s).length === 3)
    expect(ids(s)).toEqual([`${SKRIPT}:1`, `${SKRIPT}:2`, `${SKRIPT}:3`])
    await benennePinIn(s, zweiter.id, 'Lösungen Blatt 2')
    expect(pinsIn(bestandVon(s))[1]).toEqual({ ...zweiter, name: 'Lösungen Blatt 2' })
  })

  it('eine beschädigte Datei wird nie überschrieben', async () => {
    const p = new Platte()
    p.schreibe(pfade.angepinnt(), '{"pins": [{"id": "A"')
    const s = await geraet(p)
    await pinneSeite(s, { quelle: SKRIPT, seite: 1, titel: 'ET2' })
    await s.speichereAlles()
    expect(p.text(pfade.angepinnt())).toBe('{"pins": [{"id": "A"')
    expect(pinsIn(bestandVon(s))).toEqual([])
  })

  it('ein Pin vom PC erscheint am Handy ohne Neustart', async () => {
    const p = new Platte()
    const pc = await geraet(p)
    const handy = await geraet(p)
    await pinneSeite(pc, { quelle: SKRIPT, seite: 7, titel: 'ET2' })
    await pc.speichereAlles()
    await bis(() => ids(handy).join() === `${SKRIPT}:7`)
  })

  it('zwei Geräte pinnen gleichzeitig: beide Pins bleiben, keine Konfliktfrage', async () => {
    const p = new Platte()
    p.schreibe(pfade.angepinnt(), pinsText([{ id: 'P0', quelle: SKRIPT, seite: 1, name: 'Start', am: '2026-11-30T09:00:00Z' }]))
    const pc = await geraet(p)
    const handy = await geraet(p)
    // beide ändern denselben Stand, bevor einer vom anderen weiß
    await pinneSeite(pc, { quelle: SKRIPT, seite: 12, titel: 'ET2' })
    await pinneSeite(handy, { quelle: BUCH, seite: 4, titel: 'Formeln' })
    await Promise.all([pc.speichereAlles(), handy.speichereAlles()])
    const ziel = [`${SKRIPT}:1`, `${SKRIPT}:12`, `${BUCH}:4`].sort().join()
    await bis(() => [pc, handy].every((s) => [...ids(s)].sort().join() === ziel && s.konflikte().length === 0))
    expect([...p.dateien.keys()].filter((k) => k.includes('sync-conflict'))).toEqual([])
    // es gab wirklich eine Konfliktkopie, und die App hat sie ohne Menschen vereinigt
    expect(pc.automatischErledigt + handy.automatischErledigt).toBeGreaterThan(0)
  })
})
