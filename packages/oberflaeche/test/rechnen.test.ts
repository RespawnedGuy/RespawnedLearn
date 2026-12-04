import { describe, expect, it } from 'vitest'
import { mathjsonWert } from '@rl/kern'
import { formelInfo, kurve, nachbereiten, setzeEin, symbolName, vereinfache, vorbereiten } from '../src/rechnen/rechnen'

// Gegen die echte Compute Engine 0.194.2: die Fälle, die beim Probieren aufgefallen sind
describe('Formel vorbereiten und Ergebnis schreiben', () => {
  it('liest das deutsche Komma und \\varphi richtig', () => {
    expect(vorbereiten('1{,}5 x')).toBe('1.5 x')
    expect(vorbereiten('\\sin(\\omega t + \\varphi)')).toBe('\\sin(\\omega t + \\operatorname{varphi})')
    expect(vorbereiten('\\left( a \\right)')).toBe('( a )')
  })

  it('schreibt Zahlen deutsch mit höchstens 6 Stellen', () => {
    expect(nachbereiten('U_0(0.632\\,120\\,558\\,828\\,557)')).toBe('U_0(0{,}632121)')
    expect(nachbereiten('12\\,345x')).toBe('12345x')
    expect(nachbereiten('\\mathrm{varphi}+\\tilde\\infty')).toBe('\\varphi+\\infty')
  })
})

describe('Formel lesen', () => {
  it('nennt Seiten und Variablen; U_0 vor einer Klammer ist ein Faktor, keine Funktion', async () => {
    const f = await formelInfo('u = U_0 (1 - e^{-t/(R C)})')
    expect(f?.links).toBe('u')
    expect(f?.variablen.map((v) => v.name).sort()).toEqual(['C', 'R', 'U_0', 't'])
    const k = await kurve(f!.rechts)
    expect(mathjsonWert(k!.json, { U_0: 10, R: 1000, C: 0.001, t: 1 })).toBeCloseTo(6.3212, 4)
  })

  it('gibt griechische Namen als LaTeX zurück', async () => {
    const f = await formelInfo('y = \\sin(\\omega t + \\varphi)')
    expect(f?.rechtsVariablen.map((v) => v.latex).sort()).toEqual(['\\omega', '\\varphi', 't'])
    expect(await symbolName('\\varphi')).toBe('varphi')
    expect(await symbolName('\\omega')).toBe('omega')
  })

  it('setzt bei einer Gleichung mit mehr als einem Namen links auch links ein', async () => {
    const f = await formelInfo('a^2 + b^2 = c^2')
    expect(f?.variablen.map((v) => v.name).sort()).toEqual(['a', 'b', 'c'])
  })

  it('erkennt Unlesbares', async () => {
    expect(await formelInfo('\\cdot')).toBeNull()
    expect(await kurve('\\frac{')).toBeNull()
  })
})

describe('Einsetzen', () => {
  it('rechnet aus, wenn alle Werte da sind', async () => {
    expect(await setzeEin('I = \\frac{U}{R}', { U: 10, R: 1000 })).toEqual({ latex: 'I = 0{,}01' })
    expect(await setzeEin('u = U_0 (1 - e^{-t/(R C)})', { U_0: 10, R: 1000, C: 0.001, t: 1 })).toEqual({ latex: 'u = 6{,}32121' })
    expect(await setzeEin('A = \\pi r^2', { r: 2 })).toEqual({ latex: 'A = 12{,}5664' })
    expect(await setzeEin('E = 1{,}5 m', { m: 2 })).toEqual({ latex: 'E = 3' })
  })

  it('lässt fehlende Werte als Formel stehen', async () => {
    expect(await setzeEin('I = \\frac{U}{R}', { U: 10 })).toEqual({ latex: 'I = \\frac{10}{R}' })
  })

  it('setzt auf beiden Seiten ein, wenn links eine Formel steht', async () => {
    expect(await setzeEin('a^2 + b^2 = c^2', { a: 3, b: 4 })).toEqual({ latex: '25 = c^2' })
  })

  it('meldet nicht reelle Ergebnisse', async () => {
    expect(await setzeEin('y = \\sqrt{x}', { x: -4 })).toEqual({ fehler: 'Das Ergebnis ist keine reelle Zahl.' })
  })
})

describe('Vereinfachen', () => {
  it('vereinfacht die rechte Seite und lässt die linke stehen', async () => {
    expect(await vereinfache('f = \\frac{x^2 - 1}{x - 1}')).toEqual({ latex: 'f = x+1' })
    expect(await vereinfache('\\sin^2 x + \\cos^2 x')).toEqual({ latex: '1' })
  })
})
