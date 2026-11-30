// Angepinnte Seiten (Vertrag Lernen 1.15): Lesen, Anpinnen ohne Doppel, Lösen, Umbenennen, Zurücklegen, Vereinigen
import { describe, expect, it } from 'vitest'
import { PINS_PFAD, automatisch, benennePin, legePinZurueck, liesPins, loesePin, pfade, pinName, pinne, pinsText, pinVon, vereinigePins, type Pin } from '../src'

const pin = (id: string, quelle: string, seite: number, name = `${quelle} S. ${seite}`): Pin => ({ id, quelle, seite, name, am: '2026-11-30T10:00:00+01:00' })

describe('Angepinnte Seiten lesen und schreiben', () => {
  it('liegt unter lernen/angepinnt.json', () => {
    expect(pfade.angepinnt()).toBe('lernen/angepinnt.json')
    expect(PINS_PFAD).toBe(pfade.angepinnt())
  })

  it('fehlende oder leere Datei: keine Pins; unlesbare: null, damit sie niemand leer überschreibt', () => {
    expect(liesPins(undefined)).toEqual([])
    expect(liesPins('  \n')).toEqual([])
    expect(liesPins('{"pins": [{"id": "a"')).toBeNull()
    expect(liesPins('[]')).toBeNull()
    expect(liesPins('{"andere": 1}')).toBeNull()
  })

  it('rund: schreiben und wieder lesen ergibt dieselbe Liste in derselben Reihenfolge', () => {
    const pins = [pin('B', 'S1', 12, 'Formeln Kap. 3'), pin('A', 'BUCH', 2)]
    const text = pinsText(pins)
    expect(text.endsWith('\n')).toBe(true)
    expect(liesPins(text)).toEqual(pins)
  })

  it('ungültige Einträge und doppelte Seiten fallen weg, unbekannte Felder bleiben', () => {
    const text = JSON.stringify({
      pins: [
        { id: 'A', quelle: 'S1', seite: 3, name: 'x', am: '', farbe: 'rot' },
        { id: 'B', quelle: 'S1', seite: 3, name: 'doppelt', am: '' },
        { id: 'C', quelle: '', seite: 1 },
        { id: 'D', quelle: 'S1', seite: 0 },
        { id: 'E', quelle: 'S1', seite: 1.5 },
        { quelle: 'S1', seite: 4 },
        { id: 'F', quelle: 'S2', seite: 7 }
      ]
    })
    const pins = liesPins(text)!
    expect(pins.map((p) => p.id)).toEqual(['A', 'F'])
    expect(pins[0].farbe).toBe('rot')
    expect(pins[1].name).toBe('')
  })
})

describe('Anpinnen, lösen, umbenennen', () => {
  it('vorbelegter Name aus Titel und Seite', () => {
    expect(pinName('Elektrotechnik 1', 12)).toBe('Elektrotechnik 1 S. 12')
    expect(pinName('  ', 4)).toBe('S. 4')
  })

  it('dieselbe Seite zweimal anpinnen ergibt keinen zweiten Pin', () => {
    const eins = pinne([], pin('A', 'S1', 12))
    expect(pinne(eins, pin('B', 'S1', 12))).toBe(eins)
    expect(pinne(eins, pin('C', 'S1', 13)).map((p) => p.id)).toEqual(['A', 'C'])
    expect(pinVon(eins, 'S1', 12)?.id).toBe('A')
    expect(pinVon(eins, 'S1', 13)).toBeUndefined()
  })

  it('lösen nimmt nur diesen Pin heraus, zurücklegen bringt ihn an seine Stelle', () => {
    const pins = [pin('A', 'S1', 1), pin('B', 'S1', 2), pin('C', 'S1', 3)]
    const ohne = loesePin(pins, 'B')
    expect(ohne.map((p) => p.id)).toEqual(['A', 'C'])
    expect(legePinZurueck(ohne, pins[1], 1)).toEqual(pins)
    // inzwischen wieder angepinnt: nicht doppelt
    const wieder = pinne(ohne, pin('X', 'S1', 2))
    expect(legePinZurueck(wieder, pins[1], 1)).toBe(wieder)
  })

  it('umbenennen ändert nur den Namen; leer ändert nichts', () => {
    const pins = [pin('A', 'S1', 1, 'alt')]
    expect(benennePin(pins, 'A', '  Lösungen Blatt 2 ')[0].name).toBe('Lösungen Blatt 2')
    expect(benennePin(pins, 'A', '  ')[0].name).toBe('alt')
  })
})

describe('Konflikt ohne Menschen (Grundlagen 8)', () => {
  it('vereinigt nach id: eigene Reihenfolge zuerst, neue der anderen dahinter, je Seite einer', () => {
    const eigen = pinsText([pin('A', 'S1', 1), pin('B', 'S1', 2)])
    const andere = pinsText([pin('A', 'S1', 1), pin('C', 'S2', 5), pin('D', 'S1', 2, 'gleiche Seite')])
    expect(liesPins(vereinigePins(eigen, andere))!.map((p) => p.id)).toEqual(['A', 'B', 'C'])
    expect(vereinigePins(eigen, '{"pins": [')).toBeNull()
  })

  it('automatisch: zwei Geräte pinnen gleichzeitig, beide Pins bleiben, keine Konfliktfrage', () => {
    const original = pinsText([pin('A', 'S1', 1), pin('B', 'S1', 2)])
    const kopie = pinsText([pin('A', 'S1', 1), pin('C', 'S2', 9)])
    const a = automatisch(PINS_PFAD, original, kopie)
    expect(a?.art).toBe('zusammen')
    expect(liesPins(a && a.art === 'zusammen' ? a.text : '')!.map((p) => p.id)).toEqual(['A', 'B', 'C'])
    // nichts Neues in der Kopie: Kopie weg
    expect(automatisch(PINS_PFAD, original, pinsText([pin('B', 'S1', 2)]))).toEqual({ art: 'weg' })
    // kaputte Kopie, die nicht Anfang der Datei ist: ein Mensch entscheidet
    expect(automatisch(PINS_PFAD, original, '{"pins": [{"id": "Z"')).toBeNull()
    // dieselbe Regel gilt nur für diese Datei
    expect(automatisch('lernen/andere.json', original, kopie)).toBeNull()
  })
})
