import { describe, expect, it } from 'vitest'
import { MAX_TEIL, liesInStuecken, teileAuf } from '../src/daten/stuecke'
import { Platte, ablageImSpeicher } from '../src/daten/ablageImSpeicher'

// Absturz am Pixel 10 (2026-12-03): Ein Skript mit 316 MB kam in einem Stück, Androids Java-Speicher (256 MB) lief über.
// Geprüft wird, dass nie ein Aufruf mehr als MAX_TEIL verlangt und dass die Stücke byte-genau die Datei ergeben.

function datei(n: number) {
  const d = new Uint8Array(n)
  for (let i = 0; i < n; i++) d[i] = (i * 31 + 7) & 255
  return d
}

/** Byte-Vergleich ohne `toEqual`, das bei Millionen Einträgen sehr langsam ist */
const gleich = (a: Uint8Array, b: Uint8Array) => Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.length), Buffer.from(b.buffer, b.byteOffset, b.length)) === 0

function zaehlend(d: Uint8Array) {
  const aufrufe: [number, number][] = []
  const lies = async (ab: number, laenge: number) => {
    aufrufe.push([ab, laenge])
    return d.slice(ab, ab + laenge)
  }
  return { lies, aufrufe }
}

describe('Große Dateien in Stücken', () => {
  it('eine kleine Datei braucht genau einen Aufruf', async () => {
    const d = datei(1000)
    const z = zaehlend(d)
    expect(await liesInStuecken(z.lies)).toEqual(d)
    expect(z.aufrufe).toEqual([[0, MAX_TEIL]])
  })

  it('eine große Datei kommt in Stücken von höchstens MAX_TEIL und byte-genau zusammen', async () => {
    const d = datei(2 * MAX_TEIL + 12345)
    const z = zaehlend(d)
    const ganz = await liesInStuecken(z.lies)
    expect(ganz.length).toBe(d.length)
    expect(gleich(ganz, d)).toBe(true)
    expect(z.aufrufe.map(([ab]) => ab)).toEqual([0, MAX_TEIL, 2 * MAX_TEIL])
    expect(z.aufrufe.every(([, n]) => n <= MAX_TEIL)).toBe(true)
  })

  it('genau ein Vielfaches von MAX_TEIL endet mit einem leeren Stück', async () => {
    const d = datei(MAX_TEIL)
    const z = zaehlend(d)
    expect(gleich(await liesInStuecken(z.lies), d)).toBe(true)
    expect(z.aufrufe).toEqual([
      [0, MAX_TEIL],
      [MAX_TEIL, MAX_TEIL]
    ])
  })

  it('teilt einen Bereich für pdf.js in Stücke von höchstens MAX_TEIL', () => {
    expect(teileAuf(0, 10, 4)).toEqual([
      [0, 4],
      [4, 8],
      [8, 10]
    ])
    expect(teileAuf(5, 5, 4)).toEqual([])
    const g = teileAuf(1000, 1000 + 3 * MAX_TEIL + 1)
    expect(g.length).toBe(4)
    expect(g.every(([a, b]) => b - a <= MAX_TEIL)).toBe(true)
  })

  it('die Ablage im Arbeitsspeicher liest Stücke wie Rust und lehnt mehr als MAX_TEIL ab', async () => {
    const platte = new Platte()
    const d = datei(5000)
    platte.schreibe('anhaenge/s.pdf', d)
    const a = ablageImSpeicher(platte)
    expect(await a.leseTeil!('anhaenge/s.pdf', 4990, 100)).toEqual(d.slice(4990))
    await expect(a.leseTeil!('anhaenge/s.pdf', 0, MAX_TEIL + 1)).rejects.toThrow()
    expect(await liesInStuecken((ab, n) => a.leseTeil!('anhaenge/s.pdf', ab, n), 1024)).toEqual(d)
  })
})
