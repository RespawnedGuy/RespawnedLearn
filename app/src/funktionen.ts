// Welche Funktionen die Funktionsleiste (Stil „Linie“) außerhalb von Skript und Buch zeigt. Skript und Buch bringen
// ihre Werkzeuge selbst mit (Werkzeugleiste). Rein, damit die Belegung ohne Oberfläche testbar ist.
import type { PlusZiel } from './plus'

export interface LeistenFunktion {
  id: string
  titel: string
  symbol: string
  /** Wohin die Funktion führt (Adresse) oder was sie tut */
  ziel: string | ((knopf?: HTMLElement) => void)
  aktiv?: boolean
  hinweis?: string
}

/** Lernen: die Runde (auch die Runde eines Moduls) und alle Karten. Nur im Bereich Lernen. */
export function lernFunktionen(ort: string[]): LeistenFunktion[] {
  if (ort[0] !== 'lernen') return []
  const alle = ort[1] === 'alle'
  return [
    { id: 'runde', titel: 'Runde', symbol: 'runde', ziel: '#/lernen', aktiv: !alle },
    { id: 'alle', titel: 'Alle Karten', symbol: 'karten', ziel: '#/lernen/alle', aktiv: alle }
  ]
}

/** Mitschrift: was bisher hinter dem „+“ lag. Handlungen, darum ohne `aktiv`. */
export function mitschriftFunktionen(plus: PlusZiel | null): LeistenFunktion[] {
  if (!plus) return []
  return [
    { id: 'baustein', titel: 'Baustein', symbol: 'markieren', ziel: () => plus.baustein(), hinweis: 'Merkt den markierten Text, sonst den Absatz am Cursor, als Baustein' },
    { id: 'lernkarte', titel: 'Lernkarte', symbol: 'lernkarte', ziel: () => plus.lernkarte(), hinweis: 'Nimmt den markierten Text, sonst den Absatz am Cursor' },
    { id: 'formel', titel: 'Formel', symbol: 'formel', ziel: () => plus.formel(), hinweis: 'Formel am Cursor: Werte einsetzen, vereinfachen, als Graph zeichnen' },
    { id: 'kamera', titel: 'Kamera', symbol: 'kamera', ziel: () => plus.kamera() },
    { id: 'foto', titel: 'Foto', symbol: 'foto', ziel: () => plus.foto() }
  ]
}

/** Ansichten mit Werkzeugleiste (Skript, Notizbuch, Tafelwerk): dort steht „Angepinnt“ in der Leiste, der Kopf braucht keine Pinnnadel */
export function hatWerkzeugleiste(ort: string[]): boolean {
  if (ort[0] === 'sammeln') return !!ort[1] && ort[1] !== 'modul' && ort[1] !== 'mitschrift'
  return ort[0] === 'nutzen' && ort[1] === 'tafelwerk'
}

/** „Angepinnt“ (Lernen 1.15) hinten an die Funktionsleiste am Handy, wenn sie Funktionen hat (Lernen, Mitschrift) */
export function mitPins(funktionen: LeistenFunktion[], tun: (knopf?: HTMLElement) => void): LeistenFunktion[] {
  if (!funktionen.length) return funktionen
  return [...funktionen, { id: 'angepinnt', titel: 'Angepinnt', symbol: 'pin', ziel: tun, hinweis: 'Angepinnte Seiten öffnen' }]
}
