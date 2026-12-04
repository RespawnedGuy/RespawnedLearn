// Was ein aufgezogenes Rechteck im Werkzeug Markieren ergibt (Nils 2026-12-04: Markieren aufgeteilt). Jede Art tut
// nach dem Loslassen genau eine Sache, in Skript, Notizbuch und Pin-Fenster gleich. Die zuletzt gewählte Art bleibt je
// Gerät (localStorage), wie die Lage der Werkzeugleiste. Antippen einer vorhandenen Markierung öffnet in jeder Art das
// volle Menü wie bisher.
import { useSyncExternalStore } from 'react'

export type MarkierArt = 'baustein' | 'lernkarte' | 'kopieren'

export const MARKIER_ARTEN: { art: MarkierArt; titel: string; symbol: string; taste: string; hinweis: string }[] = [
  { art: 'baustein', titel: 'Markieren', symbol: 'markieren', taste: 'm', hinweis: 'Rechteck ziehen: Baustein mit Namen; eine Markierung antippen zum Bearbeiten, halten und ziehen zum Verschieben' },
  { art: 'lernkarte', titel: 'Lernkarte', symbol: 'lernkarte', taste: 'k', hinweis: 'Rechteck ziehen: Lernkarte, die Stelle ist die Antwort' },
  { art: 'kopieren', titel: 'Kopieren', symbol: 'kopieren', taste: 'c', hinweis: 'Rechteck ziehen: die Stelle kopieren und im Notizbuch einfügen' }
]

const SCHLUESSEL = 'rl-markierart'

/** Gespeicherten Wert lesen; Unbekanntes oder nichts ergibt „baustein“ */
export function liesMarkierArt(roh: string | null | undefined): MarkierArt {
  return MARKIER_ARTEN.some((a) => a.art === roh) ? (roh as MarkierArt) : 'baustein'
}

const hoerer = new Set<() => void>()
let jetzt: MarkierArt | null = null

export function markierArt(): MarkierArt {
  if (jetzt === null) {
    try {
      jetzt = liesMarkierArt(localStorage.getItem(SCHLUESSEL))
    } catch {
      jetzt = 'baustein'
    }
  }
  return jetzt
}

export function setzeMarkierArt(art: MarkierArt): void {
  jetzt = art
  try {
    localStorage.setItem(SCHLUESSEL, art)
  } catch {
    // privater Modus o. Ä.: gilt dann nur bis zum Neustart
  }
  for (const h of hoerer) h()
}

export function useMarkierArt(): MarkierArt {
  return useSyncExternalStore(
    (h) => {
      hoerer.add(h)
      return () => hoerer.delete(h)
    },
    markierArt,
    () => 'baustein'
  )
}
