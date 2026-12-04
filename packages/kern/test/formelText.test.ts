import { describe, expect, it } from 'vitest'
import { codeBereiche, formelAn, formeln, formelZeile, fuegeUnterFormel, liesZahl, zahlLatex } from '../src/formelText'

describe('Formeln im Text finden', () => {
  const text = 'Ohm: $U = R I$ gilt.\n\n$$I = \\frac{U}{R}$$\n\nPreis 5$ und $ x $ nicht.\n```\n$a+b$\n```\n'

  it('findet Satz- und Blockformeln, nicht im Codeblock, nicht bei Dollarbeträgen', () => {
    const f = formeln(text)
    expect(f.map((x) => [x.latex, x.block])).toEqual([
      ['U = R I', false],
      ['I = \\frac{U}{R}', true]
    ])
    expect(text.slice(f[1].von, f[1].bis)).toBe('$$I = \\frac{U}{R}$$')
  })

  it('findet die Formel an der Cursorstelle oder an einer Auswahl', () => {
    expect(formelAn(text, 8)?.latex).toBe('U = R I')
    expect(formelAn(text, 2)).toBeNull()
    expect(formelAn(text, 0, 7)?.latex).toBe('U = R I')
    expect(formelAn(text, text.indexOf('frac'))?.block).toBe(true)
  })

  it('kennt Codeblöcke, auch einen nicht geschlossenen', () => {
    expect(codeBereiche('a\n```\nb\n```\nc')).toEqual([[2, 11]])
    expect(codeBereiche('a\n```js\nb')).toEqual([[2, 9]])
  })
})

describe('Ergebnis unter die Formel setzen', () => {
  it('setzt eine neue Formelzeile als eigenen Absatz hinter die Zeile der Formel', () => {
    const text = 'Ohm: $U = R I$ gilt.\nWeiter'
    const f = formeln(text)[0]
    const r = fuegeUnterFormel(text, f, formelZeile('U = 10'))
    expect(r.text).toBe('Ohm: $U = R I$ gilt.\n\n$$U = 10$$\nWeiter')
    expect(r.text.slice(r.von, r.bis)).toBe('$$U = 10$$')
  })

  it('geht auch am Textende', () => {
    const text = '$$a = b$$'
    const r = fuegeUnterFormel(text, formeln(text)[0], 'X')
    expect(r.text).toBe('$$a = b$$\n\nX')
    expect(r.bis).toBe(r.text.length)
  })
})

describe('Zahlen deutsch', () => {
  it('schreibt LaTeX mit Komma und sinnvollen Stellen', () => {
    expect(zahlLatex(0.01)).toBe('0{,}01')
    expect(zahlLatex(6.321205588285577)).toBe('6{,}32121')
    expect(zahlLatex(-42)).toBe('-42')
    expect(zahlLatex(0)).toBe('0')
    expect(zahlLatex(1.5e-7)).toBe('1{,}5 \\cdot 10^{-7}')
    expect(zahlLatex(9.99999e9)).toBe('1 \\cdot 10^{10}')
    expect(zahlLatex(Infinity)).toBe('\\infty')
    expect(zahlLatex(NaN)).toBe('\\text{?}')
  })

  it('liest Komma und Punkt, sonst null', () => {
    expect(liesZahl('0,5')).toBe(0.5)
    expect(liesZahl(' 1 000 ')).toBe(1000)
    expect(liesZahl('-2.5e3')).toBe(-2500)
    expect(liesZahl('.5')).toBe(0.5)
    expect(liesZahl('abc')).toBeNull()
    expect(liesZahl('')).toBeNull()
    expect(liesZahl('1,2,3')).toBeNull()
  })
})
