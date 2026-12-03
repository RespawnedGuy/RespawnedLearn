// Bausteine aus Mitschriften im Tafelwerk (Vertrag Lernen 1.16): Textfeld mit Verweis auf die Blockkennung
import { describe, expect, it } from 'vitest'
import { alleBausteine, buchSeiteJson, liesBuchSeite, loeschwirkung, markeImBuch, pfade, sucheImTafelwerk, textAmEnde, textHoehe, vergleicheVersionen, VERTRAG } from '../src'

const NOTIZ = '01JNOTIZ000000000000000001'
const TAB = '01JTAFEL000000000000000001'
const MARKEN = `---\nnotiz: "[[${NOTIZ}]]"\n---\n- ^k3m9 · Maschenregel #kirchhoff %%rt 2026-11-21%% ^i9\n`
const SEITE = buchSeiteJson({ bilder: [], verweise: [], texte: [{ id: 't1', x: 48, y: 60, b: 700, text: 'Die Summe der Spannungen in einer Masche ist null.', anhang: NOTIZ, marke: 'i9' }], rest: {} })

describe('Textfeld aus einer Mitschrift', () => {
  it('Vertrag mindestens 1.16', () => {
    expect(vergleicheVersionen(VERTRAG, '1.16')).toBeGreaterThanOrEqual(0)
  })

  it('anhang und marke bleiben beim Lesen und Schreiben erhalten, nur zusammen', () => {
    const s = liesBuchSeite(SEITE)
    expect(s.texte![0]).toMatchObject({ anhang: NOTIZ, marke: 'i9' })
    expect(buchSeiteJson(s)).toBe(SEITE)
    const halb = liesBuchSeite(JSON.stringify({ bilder: [], verweise: [], texte: [{ id: 't2', x: 0, y: 0, b: 300, text: 'x', marke: 'i9' }] }))
    expect(halb.texte![0].marke).toBeUndefined()
  })

  it('zählt wie ein ✦-Verweis: Löschen in der Mitschrift legt nur weg', () => {
    const texte = new Map([[pfade.buchSeite(TAB, 1), SEITE]])
    expect(markeImBuch(texte, NOTIZ, 'i9')).toBe(true)
    expect(markeImBuch(texte, 'ANDERE', 'i9')).toBe(false)
    expect(loeschwirkung({ text: '' }, markeImBuch(texte, NOTIZ, 'i9'))).toBe('weglegen')
  })

  it('die Suche findet es über Name und Schlagwort des Bausteins und über die Abschrift', () => {
    const texte = new Map([
      [pfade.buchSeite(TAB, 1), SEITE],
      [pfade.marken('lernen', NOTIZ), MARKEN]
    ])
    const b = alleBausteine(texte)
    const suche = (q: string) => sucheImTafelwerk(texte, [{ id: TAB, titel: 'ET' }], b, q, () => 'Mitschrift ET')
    expect(suche('kirchhoff').map((t) => [t.art, t.titel, t.y])).toEqual([['baustein', 'Maschenregel', 60]])
    expect(suche('masche null').map((t) => t.art)).toEqual(['baustein'])
  })

  it('Platz am Ende der Seite: unter allem, sonst null für die nächste Seite', () => {
    expect(textAmEnde([], [], [], 'kurz', Math.SQRT2)).toEqual({ x: 48, y: 48, b: 700 })
    // zwei Zeilen à 40 plus 16 Luft unter dem Textfeld bei 400, dann 24 Abstand
    expect(textAmEnde([{ y: 100, h: 200 }], [{ oben: 0, unten: 350 }], [{ y: 400, b: 700, text: 'a\nb' }], 'neu', Math.SQRT2)!.y).toBe(520)
    expect(textAmEnde([{ y: 1300, h: 100 }], [], [], 'neu', Math.SQRT2)).toBeNull()
  })

  it('geschätzte Höhe: Umbruch nach Breite, jede Zeile mindestens eine', () => {
    expect(textHoehe('a', 700)).toBe(56)
    expect(textHoehe('a\nb\nc', 700)).toBe(136)
    // 120 Zeichen bei 53 je Zeile: drei Zeilen
    expect(textHoehe('x'.repeat(120), 700)).toBe(136)
  })
})
