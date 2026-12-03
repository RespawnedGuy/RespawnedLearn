import { describe, expect, it } from 'vitest'
import { seitenzahlMitMerken, type Merkliste, type Zaehler } from '../src/pdf/seitenzahl'

// Absturz am Handy (2026-12-03): Die Übersicht lud alle Skripte gleichzeitig und behielt sie. Geprüft wird hier, dass
// immer nur eine Datei zur Zeit geladen wird, dass gemerkte Zahlen gar nichts laden und dass eine geänderte Datei neu zählt.

function aufbau(seiten: Record<string, number>, groessen: Record<string, number | undefined>) {
  let gleichzeitig = 0
  let hoechstens = 0
  const geladen: string[] = []
  const offen = new Map<string, number>()
  const z: Zaehler = {
    groesse: (p) => groessen[p],
    offen: (p) => (offen.has(p) ? Promise.resolve(offen.get(p)!) : undefined),
    async zaehle(p) {
      gleichzeitig++
      hoechstens = Math.max(hoechstens, gleichzeitig)
      geladen.push(p)
      await new Promise((r) => setTimeout(r, 5))
      gleichzeitig--
      return seiten[p] ?? 0
    }
  }
  let gespeichert: Record<string, number> = {}
  const merk: Merkliste = { lies: () => ({ ...gespeichert }), schreib: (m) => (gespeichert = { ...m }) }
  return { z, merk, geladen, offen, hoechstens: () => hoechstens, gespeichert: () => gespeichert }
}

describe('Seitenzahl ohne Behalten', () => {
  it('zählt viele Skripte eins nach dem anderen, nie gleichzeitig', async () => {
    const a = aufbau({ 'a.pdf': 10, 'b.pdf': 20, 'c.pdf': 30 }, { 'a.pdf': 1, 'b.pdf': 2, 'c.pdf': 3 })
    const zahl = seitenzahlMitMerken(a.z, a.merk)
    expect(await Promise.all(['a.pdf', 'b.pdf', 'c.pdf'].map(zahl))).toEqual([10, 20, 30])
    expect(a.hoechstens()).toBe(1)
    expect(a.geladen).toEqual(['a.pdf', 'b.pdf', 'c.pdf'])
  })

  it('lädt beim nächsten Start nichts, solange die Datei gleich groß ist', async () => {
    const a = aufbau({ 'a.pdf': 10 }, { 'a.pdf': 1000 })
    await seitenzahlMitMerken(a.z, a.merk)('a.pdf')
    const neuerStart = seitenzahlMitMerken(a.z, a.merk)
    expect(await neuerStart('a.pdf')).toBe(10)
    expect(a.geladen).toEqual(['a.pdf'])
  })

  it('zählt neu, wenn sich die Datei geändert hat, und vergisst die alte Zahl', async () => {
    const groessen: Record<string, number> = { 'a.pdf': 1000 }
    const seiten = { 'a.pdf': 10 }
    const a = aufbau(seiten, groessen)
    await seitenzahlMitMerken(a.z, a.merk)('a.pdf')
    groessen['a.pdf'] = 2000
    seiten['a.pdf'] = 12
    expect(await seitenzahlMitMerken(a.z, a.merk)('a.pdf')).toBe(12)
    expect(a.gespeichert()).toEqual({ 'a.pdf|2000': 12 })
  })

  it('fragt ein schon offenes Dokument, statt es noch einmal zu laden', async () => {
    const a = aufbau({}, { 'a.pdf': 1 })
    a.offen.set('a.pdf', 7)
    expect(await seitenzahlMitMerken(a.z, a.merk)('a.pdf')).toBe(7)
    expect(a.geladen).toEqual([])
  })

  it('lädt dieselbe Datei bei gleichzeitigen Fragen nur einmal', async () => {
    const a = aufbau({ 'a.pdf': 5 }, { 'a.pdf': 1 })
    const zahl = seitenzahlMitMerken(a.z, a.merk)
    expect(await Promise.all([zahl('a.pdf'), zahl('a.pdf')])).toEqual([5, 5])
    expect(a.geladen).toEqual(['a.pdf'])
  })

  it('merkt nichts bei unbekannter Größe oder fehlender Datei', async () => {
    const a = aufbau({ 'a.pdf': 5 }, { 'a.pdf': undefined, 'weg.pdf': 3 })
    const zahl = seitenzahlMitMerken(a.z, a.merk)
    expect(await zahl('a.pdf')).toBe(5)
    expect(await zahl('weg.pdf')).toBe(0)
    expect(a.gespeichert()).toEqual({})
  })

  it('ein Fehler beim Zählen hält die übrigen nicht auf', async () => {
    const a = aufbau({ 'b.pdf': 4 }, { 'a.pdf': 1, 'b.pdf': 2 })
    const alt = a.z.zaehle
    a.z.zaehle = (p) => (p === 'a.pdf' ? Promise.reject(new Error('kaputt')) : alt(p))
    const zahl = seitenzahlMitMerken(a.z, a.merk)
    const [x, y] = await Promise.allSettled([zahl('a.pdf'), zahl('b.pdf')])
    expect(x.status).toBe('rejected')
    expect(y).toEqual({ status: 'fulfilled', value: 4 })
  })
})
