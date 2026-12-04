import { describe, expect, it } from 'vitest'
import { achsenVariable, graphBlock, graphBloecke, liesGraph, setzeWert } from '../src/graph'

const BEISPIEL = 'u = U_0 (1 - e^{-t/(R C)})\nt: 0 .. 5\nU_0 = 10\nR = 1000\nC = 0,001'

describe('Graph-Block lesen (Vertrag Lernen 1.17)', () => {
  it('liest das Beispiel aus dem Vertrag', () => {
    const g = liesGraph(BEISPIEL)
    expect(g.x).toEqual({ name: 't', von: 0, bis: 5 })
    expect(g.y).toBeNull()
    expect(g.werte.map((w) => [w.name, w.wert, w.zeile])).toEqual([
      ['U_0', 10, 2],
      ['R', 1000, 3],
      ['C', 0.001, 4]
    ])
    expect(g.kurven).toEqual([{ name: 'u', latex: 'U_0 (1 - e^{-t/(R C)})', zeile: 0 }])
  })

  it('ohne Bereich gilt x von -10 bis 10; ein zweiter Bereich ist der senkrechte', () => {
    expect(liesGraph('x^2').x).toEqual({ name: 'x', von: -10, bis: 10 })
    const g = liesGraph('\\sin x\nx: -3,5 .. 3.5\ny: 2 .. -2')
    expect(g.x).toEqual({ name: 'x', von: -3.5, bis: 3.5 })
    expect(g.y).toEqual({ name: 'y', von: -2, bis: 2 })
  })

  it('nimmt das = in Klammern nicht als Name und überspringt leere Zeilen und Kommentare', () => {
    const g = liesGraph('\n% Kommentar\nf(x) = \\frac{1}{x}\n\\sum_{k=1}^{3} k x\n')
    expect(g.kurven.map((k) => [k.name, k.latex])).toEqual([
      ['f(x)', '\\frac{1}{x}'],
      [null, '\\sum_{k=1}^{3} k x']
    ])
  })

  it('ein falscher Bereich ist eine Kurve, keine Ausnahme', () => {
    expect(liesGraph('x: a .. b').kurven).toHaveLength(1)
  })
})

describe('Wert setzen (Schieber)', () => {
  it('ändert nur die Wertzeile und behält das Komma', () => {
    const neu = setzeWert(BEISPIEL, 'C', 0.0022)
    expect(neu.split('\n')).toEqual(['u = U_0 (1 - e^{-t/(R C)})', 't: 0 .. 5', 'U_0 = 10', 'R = 1000', 'C = 0,0022'])
    expect(setzeWert(BEISPIEL, 'R', 1234.56789)).toContain('R = 1234.57')
  })

  it('hängt eine fehlende Wertzeile an', () => {
    expect(setzeWert('a x\n', 'a', 2)).toBe('a x\na = 2\n')
    expect(setzeWert('a x', 'a', 2)).toBe('a x\na = 2')
  })
})

describe('Neuer Block aus einer Formel', () => {
  it('nimmt t als Achse, die übrigen Variablen bekommen 1', () => {
    expect(graphBlock('u = U_0 e^{-t/\\tau}', ['U_0', 't', 'tau'], (v) => (v === 'tau' ? '\\tau' : v))).toBe(
      '```graph\nu = U_0 e^{-t/\\tau}\nt: 0 .. 10\nU_0 = 1\n\\tau = 1\n```'
    )
  })

  it('übernimmt eingetippte Werte; die Achse wird eine Variable ohne Wert', () => {
    expect(graphBlock('I = \\frac{U}{R}', ['U', 'R'], undefined, { U: 10 })).toBe('```graph\nI = \\frac{U}{R}\nR: -10 .. 10\nU = 10\n```')
  })

  it('bevorzugt x, sonst die erste Variable; ohne Variable kein Bereich', () => {
    expect(achsenVariable(['a', 'x'])).toBe('x')
    expect(achsenVariable(['R', 'I'])).toBe('R')
    expect(graphBlock('42', [])).toBe('```graph\n42\n```')
  })
})

describe('Graph-Blöcke im Text', () => {
  it('findet nur geschlossene graph-Blöcke und ihren Inhalt', () => {
    const text = 'a\n```graph\nx^2\n```\n```js\nb\n```\n```graph\noffen'
    const b = graphBloecke(text)
    expect(b).toHaveLength(1)
    expect(b[0].inhalt).toBe('x^2')
    expect(text.slice(b[0].von, b[0].bis)).toBe('```graph\nx^2\n```')
    expect(text.slice(b[0].inhaltVon, b[0].inhaltBis)).toBe('x^2')
  })

  it('kommt mit einem leeren Block zurecht', () => {
    const b = graphBloecke('```graph\n```')
    expect(b[0].inhalt).toBe('')
  })
})
