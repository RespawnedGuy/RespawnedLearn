// @vitest-environment happy-dom
// Bausteine aus der Mitschrift ins Tafelwerk gegen den echten Speicher (Vertrag Lernen 1.16)
import { afterEach, describe, expect, it } from 'vitest'
import { Bestand, alleBausteine, imTafelwerk, liesBuchSeite, markeImBuch, neuFuerTafelwerk, pfade } from '@rl/kern'
import { Speicher } from '../../packages/oberflaeche/src/daten/speicher'
import { Platte, ablageImSpeicher } from '../../packages/oberflaeche/src/daten/ablageImSpeicher'
import { bausteinAusMitschrift } from '../src/wissen'
import { neuerTab, textInsTafelwerk } from '../src/tafelwerkDaten'

const offen: Speicher[] = []
afterEach(async () => {
  for (const s of offen.splice(0)) await s.schliesse()
})

const N = '01JBEXAMP000000000NOTIZ002'

async function geraet() {
  const p = new Platte()
  p.schreibe(pfade.karte(N), `---\nid: ${N}\ntyp: notiz\nerstellt: 2026-11-14T10:00:00+01:00\ngeaendert: 2026-11-14T10:00:00+01:00\ntitel: Vorlesung 3\n---\nIn jeder Masche ist die\nSumme der Spannungen null ^k3m9\n\nAnderes\n`)
  const s = new Speicher({ ablage: ablageImSpeicher(p, { stumm: true }), wartezeit: 10 })
  await s.oeffne()
  offen.push(s)
  return { p, s }
}

describe('Mitschrift-Baustein ins Tafelwerk', () => {
  it('wird Textfeld mit Verweis und Abschrift, zählt als drin, Löschschutz greift, Rückgängig nimmt es wieder heraus', async () => {
    const { p, s } = await geraet()
    const notiz = new Bestand(s.alleTexte()).dokumente.get(N)!
    const marke = await bausteinAusMitschrift(s, { mitschrift: notiz, anker: 'k3m9', name: 'Maschenregel #kirchhoff' })
    const tab = await neuerTab(s, 'Elektrotechnik')
    const tabs = new Set([tab])
    const b = alleBausteine(s.alleTexte()).find((x) => x.marke.id === marke)!
    expect(neuFuerTafelwerk([b], imTafelwerk(s.alleTexte(), tabs), new Set(), tabs).map((x) => x.marke.id)).toEqual([marke])

    const zurueck = await textInsTafelwerk(s, new Bestand(s.alleTexte()), b, tab)
    await s.speichereAlles()
    const t = liesBuchSeite(p.text(pfade.buchSeite(tab, 1))).texte!
    expect(t).toHaveLength(1)
    expect(t[0]).toMatchObject({ anhang: N, marke, text: 'In jeder Masche ist die\nSumme der Spannungen null', x: 48, y: 48 })
    expect(imTafelwerk(s.alleTexte(), tabs).has(`${N}#${marke}`)).toBe(true)
    expect(markeImBuch(s.alleTexte(), N, marke)).toBe(true)

    // ein zweiter landet darunter, nicht darüber
    await textInsTafelwerk(s, new Bestand(s.alleTexte()), b, tab)
    const zwei = liesBuchSeite(s.text(pfade.buchSeite(tab, 1))).texte!
    expect(zwei[1].y).toBeGreaterThan(zwei[0].y + 60)

    await zurueck()
    expect(liesBuchSeite(s.text(pfade.buchSeite(tab, 1))).texte!.map((x) => x.id)).toEqual([zwei[1].id])
  })
})
