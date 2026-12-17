import { describe, expect, it } from 'vitest'
import { andockArt, andockLage, freiRueckung, type Kasten } from '../src/andocken'

const k = (links: number, oben: number, rechts: number, unten: number): Kasten => ({ links, oben, rechts, unten })

describe('andockArt: wo das Menü nach dem Markieren hängt', () => {
  it('am Handy immer über der Funktionsleiste, egal wie die Pille am PC eingestellt ist', () => {
    expect(andockArt(390, 'links', false)).toBe('ueber')
    expect(andockArt(720, 'oben', false)).toBe('ueber')
  })
  it('am PC an der Pille: oben → darunter, links → rechts daneben, rechts → links daneben', () => {
    expect(andockArt(1280, 'oben', false)).toBe('unter')
    expect(andockArt(1280, undefined, false)).toBe('unter')
    expect(andockArt(1280, 'links', false)).toBe('rechts')
    expect(andockArt(1280, 'rechts', false)).toBe('links')
  })
  it('im Fenster einer angepinnten Seite an dessen unterem Rand, auf jedem Gerät', () => {
    expect(andockArt(390, 'oben', true)).toBe('innen-unten')
    expect(andockArt(1280, 'links', true)).toBe('innen-unten')
  })
})

describe('andockLage: Lage am Anker', () => {
  // Handy 390 × 800, Funktionsleiste unten 724–800
  const handy = k(0, 0, 390, 800)
  it('am Handy direkt über der Funktionsleiste, über die Breite', () => {
    const l = andockLage('ueber', k(0, 724, 390, 800), handy, 800)
    expect(l).toEqual({ links: 8, breite: 374, oben: null, unten: 84, maxHoehe: 708, amRand: false })
  })
  it('ohne sichtbare Leiste (Frage tippen, Tastatur offen) direkt über der Tastatur', () => {
    // Tastatur deckt 450–800: sichtbar bleibt 0–450, innerHeight bleibt 800
    const l = andockLage('ueber', null, k(0, 0, 390, 450), 800)
    expect(l.unten).toBe(358)
    expect(l.maxHoehe).toBe(434)
    expect(l.amRand).toBe(true)
  })
  it('liegt die Leiste hinter der Tastatur, zählt der Rand der Tastatur', () => {
    expect(andockLage('ueber', k(0, 724, 390, 800), k(0, 0, 390, 450), 800).unten).toBe(358)
  })
  it('auf breitem Handy-Querformat höchstens 480 px breit und mittig', () => {
    const l = andockLage('ueber', k(0, 640, 700, 700), k(0, 0, 700, 700), 700)
    expect(l.breite).toBe(480)
    expect(l.links).toBe(110)
  })
  // PC 1280 × 800
  const pc = k(0, 0, 1280, 800)
  it('am PC unter der Pille oben, mittig zu ihr', () => {
    expect(andockLage('unter', k(500, 60, 780, 104), pc, 800)).toEqual({ links: 490, breite: 300, oben: 112, unten: null, maxHoehe: 680, amRand: false })
  })
  it('nie über den Rand des Fensters', () => {
    expect(andockLage('unter', k(1100, 60, 1280, 104), pc, 800).links).toBe(972)
    expect(andockLage('unter', k(0, 60, 100, 104), pc, 800).links).toBe(8)
  })
  it('neben der senkrechten Pille links oder rechts, oben bündig', () => {
    const links = andockLage('rechts', k(0, 250, 44, 550), pc, 800)
    expect([links.links, links.oben, links.maxHoehe]).toEqual([52, 250, 542])
    const rechts = andockLage('links', k(1236, 250, 1280, 550), pc, 800)
    expect([rechts.links, rechts.oben]).toEqual([928, 250])
  })
  it('im Fenster einer angepinnten Seite am unteren Rand, nie breiter als das Fenster', () => {
    const l = andockLage('innen-unten', k(600, 100, 880, 600), pc, 800)
    expect(l).toEqual({ links: 608, breite: 264, oben: null, unten: 208, maxHoehe: 484, amRand: false })
  })
  it('im Fenster am Handy (Blatt von unten) so breit wie über der Funktionsleiste', () => {
    const l = andockLage('innen-unten', k(0, 100, 390, 844), k(0, 0, 390, 844), 844)
    expect([l.links, l.breite, l.unten]).toEqual([8, 374, 8])
  })
})

describe('freiRueckung: die markierte Stelle bleibt neben dem Menü sichtbar', () => {
  const sicht = k(0, 0, 390, 800)
  it('liegt die Stelle frei, rückt nichts', () => {
    expect(freiRueckung(k(20, 100, 300, 200), k(8, 500, 382, 716), sicht)).toBe(0)
  })
  it('liegt sie hinter dem Menü am Handy, rückt sie genau darüber', () => {
    // Menü 500–716, Stelle 600–680 → Unterkante auf 500 − 12
    expect(freiRueckung(k(20, 600, 300, 680), k(8, 500, 382, 716), sicht)).toBe(192)
  })
  it('liegt sie unter dem Menü am PC oben, rückt sie darunter (kürzerer Weg)', () => {
    // Skript sichtbar ab 104 (unter der Pille), Menü 112–400, Stelle 150–220: darüber ist kein Platz
    expect(freiRueckung(k(500, 150, 700, 220), k(490, 112, 790, 400), k(0, 104, 1280, 800))).toBe(-262)
  })
  it('seitlich neben dem Menü gilt nicht als verdeckt', () => {
    expect(freiRueckung(k(400, 300, 600, 400), k(52, 250, 352, 550), k(0, 0, 1280, 800))).toBe(0)
  })
  it('verschwindet sie hinter der aufgehenden Tastatur, kommt sie über das Menü', () => {
    // sichtbar 0–450, Menü 300–440, Stelle 600–640
    expect(freiRueckung(k(20, 600, 300, 640), k(8, 300, 382, 440), k(0, 0, 390, 450))).toBe(352)
  })
  it('ist die Stelle höher als der freie Platz, bleibt ihr oberer Rand sichtbar', () => {
    expect(freiRueckung(k(20, 300, 300, 900), k(8, 500, 382, 716), sicht)).toBe(288)
  })
})
