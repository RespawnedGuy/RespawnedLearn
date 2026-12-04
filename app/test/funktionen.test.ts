import { describe, expect, it } from 'vitest'
import { hatWerkzeugleiste, lernFunktionen, mitPins, mitschriftFunktionen } from '../src/funktionen'

describe('Funktionsleiste: Belegung je Ansicht', () => {
  it('Lernen hat Runde und Alle Karten, die Runde ist auch bei einer Modulrunde aktiv', () => {
    expect(lernFunktionen(['lernen']).map((f) => [f.id, f.aktiv])).toEqual([['runde', true], ['alle', false]])
    expect(lernFunktionen(['lernen', 'modul', 'M1']).find((f) => f.aktiv)?.id).toBe('runde')
    expect(lernFunktionen(['lernen', 'alle']).find((f) => f.aktiv)?.id).toBe('alle')
  })

  it('andere Bereiche bekommen hier keine Funktionen (Skript und Buch bringen ihre Werkzeuge selbst mit)', () => {
    for (const ort of [['sammeln'], ['sammeln', 'SKRIPT', '1'], ['nutzen'], ['einstellungen'], []]) expect(lernFunktionen(ort)).toEqual([])
  })

  it('Mitschrift: Baustein, Lernkarte, Formel, Kamera, Foto, nur solange die Mitschrift sie anbietet', () => {
    expect(mitschriftFunktionen(null)).toEqual([])
    const aufgerufen: string[] = []
    const f = mitschriftFunktionen({ baustein: () => aufgerufen.push('b'), lernkarte: () => aufgerufen.push('k'), formel: () => aufgerufen.push('r'), kamera: () => aufgerufen.push('c'), foto: () => aufgerufen.push('f') })
    expect(f.map((x) => x.id)).toEqual(['baustein', 'lernkarte', 'formel', 'kamera', 'foto'])
    expect(f.every((x) => x.aktiv === undefined)).toBe(true)
    for (const x of f) if (typeof x.ziel === 'function') x.ziel()
    expect(aufgerufen).toEqual(['b', 'k', 'r', 'c', 'f'])
  })

  it('Angepinnt (Lernen 1.15): hinten an Lernen und Mitschrift, nicht an eine leere Leiste', () => {
    const tun = () => {}
    expect(mitPins([], tun)).toEqual([])
    const f = mitPins(lernFunktionen(['lernen']), tun)
    expect(f.map((x) => x.id)).toEqual(['runde', 'alle', 'angepinnt'])
    expect(f[2].ziel).toBe(tun)
    expect(f[2].aktiv).toBeUndefined()
  })

  it('Pinnnadel im Kopf nur, wo keine Werkzeugleiste steht', () => {
    for (const ort of [['sammeln', 'SKRIPT', '3'], ['sammeln', 'buch', 'B1', '2'], ['nutzen', 'tafelwerk', 'T1'], ['nutzen', 'tafelwerk']]) expect(hatWerkzeugleiste(ort)).toBe(true)
    for (const ort of [[], ['uebersicht'], ['sammeln'], ['sammeln', 'modul', 'M1'], ['sammeln', 'mitschrift', 'N1'], ['lernen'], ['nutzen'], ['nutzen', 'B7'], ['einstellungen']]) expect(hatWerkzeugleiste(ort)).toBe(false)
  })
})
