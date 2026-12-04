import { describe, expect, it } from 'vitest'
import { abtasten, achsenSchritte, nullstellen, yBereich } from '../src/plot'
import { mathjsonSymbole, mathjsonWert, type MathJson } from '../src/mathjson'

describe('MathJSON ausrechnen', () => {
  // Köpfe so, wie die Compute Engine 0.194.2 sie für diese Formeln liefert (nachgeprüft)
  const faelle: [string, MathJson, Record<string, number>, number][] = [
    ['RC-Ladekurve', ['Multiply', 'U_0', ['Add', ['Negate', ['Power', 'ExponentialE', ['Divide', ['Negate', 't'], ['Multiply', 'C', 'R']]]], 1]], { U_0: 10, R: 1000, C: 0.001, t: 1 }, 6.321205588285577],
    ['½ x²', ['Multiply', ['Rational', 1, 2], ['Power', 'x', 2]], { x: 3 }, 4.5],
    ['∛x negativ', ['Root', 'x', 3], { x: -8 }, -2],
    ['Log zur Basis 2', ['Log', 'x', 2], { x: 8 }, 3],
    ['Log ohne Basis = 10', ['Log', 'x'], { x: 1000 }, 3],
    ['Kreisfläche', ['Multiply', 'Pi', ['Power', 'r', 2]], { r: 2 }, 4 * Math.PI],
    ['Betrag', ['Abs', 'x'], { x: -2 }, 2],
    ['Fakultät', ['Factorial', 'x'], { x: 5 }, 120],
    ['Sinus mit Phase', ['Sin', ['Add', ['Multiply', 'omega', 't'], 'varphi']], { omega: 2, t: 0, varphi: Math.PI / 2 }, 1],
    ['große Zahl', { num: '12345678901234567890' }, {}, 12345678901234567890],
    ['x^{1/3} negativ', ['Power', 'x', ['Rational', 1, 3]], { x: -27 }, -3]
  ]
  for (const [name, j, w, soll] of faelle) it(name, () => expect(mathjsonWert(j, w)).toBeCloseTo(soll, 9))

  it('Unbekanntes ergibt NaN statt einer Ausnahme', () => {
    expect(mathjsonWert(['Integrate', 'x'], { x: 1 })).toBeNaN()
    expect(mathjsonWert('y', { x: 1 })).toBeNaN()
    expect(mathjsonWert(['Error', "'unexpected-command'"], {})).toBeNaN()
  })

  it('nennt die freien Variablen ohne Konstanten', () => {
    expect(mathjsonSymbole(['Multiply', 'Pi', ['Power', 'r', 2], ['Exp', 'r'], 'ExponentialE'])).toEqual(['r'])
  })
})

describe('Abtasten', () => {
  it('zeichnet eine glatte Kurve als ein Stück, Anfang und Ende genau', () => {
    const s = abtasten((x) => x * x, -2, 2, 40)
    expect(s).toHaveLength(1)
    expect(s[0][0]).toEqual([-2, 4])
    expect(s[0][s[0].length - 1]).toEqual([2, 4])
  })

  it('trennt bei Polstellen von 1/x und tan x', () => {
    expect(abtasten((x) => 1 / x, -1, 1, 41)).toHaveLength(2)
    expect(abtasten(Math.tan, -4, 4, 401)).toHaveLength(3)
    // eine Nullstelle mit Vorzeichenwechsel trennt nicht
    expect(abtasten((x) => x * x * x, -1, 1, 40)).toHaveLength(1)
  })

  it('lässt Lücken, wo die Funktion nicht definiert ist', () => {
    const s = abtasten(Math.sqrt, -1, 1, 20)
    expect(s).toHaveLength(1)
    expect(s[0][0][0]).toBeGreaterThanOrEqual(0)
  })

  it('verfeinert an steilen Stellen', () => {
    const grob = 20
    const s = abtasten((x) => Math.exp(10 * x), 0, 1, grob)
    expect(s[0].length).toBeGreaterThan(grob + 1)
    for (let i = 1; i < s[0].length; i++) expect(s[0][i][0]).toBeGreaterThan(s[0][i - 1][0])
  })
})

describe('Bereich und Achsen', () => {
  it('wählt den senkrechten Bereich ohne Ausreißer und nimmt die Null mit', () => {
    const [lo, hi] = yBereich([abtasten((x) => 1 + x, 0, 9, 90)])
    expect(lo).toBeLessThanOrEqual(0)
    expect(hi).toBeGreaterThan(9.5)
    const [lo2, hi2] = yBereich([abtasten(Math.tan, -1.5707, 1.5707, 400)])
    expect(hi2).toBeLessThan(200)
    expect(lo2).toBeGreaterThan(-200)
  })

  it('kommt mit Konstanten und leeren Kurven zurecht', () => {
    expect(yBereich([abtasten(() => 5, 0, 1)])).toEqual([0, 10])
    expect(yBereich([])).toEqual([-10, 10])
  })

  it('macht runde Schritte', () => {
    expect(achsenSchritte(-10, 10)).toEqual([-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10])
    expect(achsenSchritte(-10, 10, 4)).toEqual([-10, -5, 0, 5, 10])
    expect(achsenSchritte(0, 5)).toEqual([0, 1, 2, 3, 4, 5])
    expect(achsenSchritte(0, 0.001)).toEqual([0, 0.0002, 0.0004, 0.0006, 0.0008, 0.001])
    expect(achsenSchritte(0.1, 0.7)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7])
    expect(achsenSchritte(1, 1)).toEqual([])
  })
})

describe('Nullstellen', () => {
  it('findet Nullstellen genau', () => {
    const n = nullstellen((x) => x * x - 2, -3, 3)
    expect(n).toHaveLength(2)
    expect(n[0]).toBeCloseTo(-Math.SQRT2, 8)
    expect(n[1]).toBeCloseTo(Math.SQRT2, 8)
    expect(nullstellen(Math.sin, -4, 4).map((x) => Number(x.toFixed(6)))).toEqual([-3.141593, 0, 3.141593])
  })

  it('hält Pole nicht für Nullstellen', () => {
    expect(nullstellen((x) => 1 / x, -1, 1, 40)).toEqual([])
    expect(nullstellen(Math.tan, 1, 2)).toEqual([])
  })
})
