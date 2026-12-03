// Welche Buchseite gerade oben im Blick ist (für „Diese Seite anpinnen“, Lernen 1.15): die letzte Seite, deren
// Oberkante über einem Drittel der Fensterhöhe liegt. Hört auf jedes Scrollen, auch in Spalten.
import { useEffect, useState, type RefObject } from 'react'

export function obersteBuchseite(seiten: Iterable<HTMLElement>, linie: number): number | null {
  let nr: number | null = null
  for (const el of seiten) {
    const n = Number(el.dataset.buchseite)
    if (!Number.isInteger(n)) continue
    if (nr === null || el.getBoundingClientRect().top <= linie) nr = n
  }
  return nr
}

export function useSichtbareBuchseite(wurzel: RefObject<HTMLElement | null>): number | null {
  const [nr, setNr] = useState<number | null>(null)
  useEffect(() => {
    let bild = 0
    const messen = () => {
      cancelAnimationFrame(bild)
      bild = requestAnimationFrame(() => {
        const el = wurzel.current
        if (el) setNr(obersteBuchseite(el.querySelectorAll<HTMLElement>('[data-buchseite]'), innerHeight / 3))
      })
    }
    messen()
    addEventListener('scroll', messen, { passive: true, capture: true })
    addEventListener('resize', messen)
    return () => {
      cancelAnimationFrame(bild)
      removeEventListener('scroll', messen, { capture: true })
      removeEventListener('resize', messen)
    }
  }, [wurzel])
  return nr
}
