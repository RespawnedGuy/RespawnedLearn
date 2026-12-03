// Angepinnte Seiten (Vertrag Lernen 1.15, 5.3): Lesezeichen auf vielgenutzte Skript- oder Buchseiten, eine Datei
// `lernen/angepinnt.json` für alle Geräte. Rein: lesen, anpinnen, lösen, umbenennen, verschieben und zwei Fassungen
// vereinigen (Konflikt ohne Menschen, Grundlagen 8).

export interface Pin {
  id: string
  /** ID eines Skripts (Anhang) oder eines Notizbuchs */
  quelle: string
  /** PDF-Seite bzw. Buchseite, ab 1 */
  seite: number
  name: string
  am: string
  /** unbekannte Felder späterer Versionen bleiben erhalten */
  [weitere: string]: unknown
}

export const PINS_PFAD = 'lernen/angepinnt.json'

function gueltig(p: unknown): p is Pin {
  if (!p || typeof p !== 'object') return false
  const x = p as Record<string, unknown>
  return typeof x.id === 'string' && x.id !== '' && typeof x.quelle === 'string' && x.quelle !== '' && Number.isInteger(x.seite) && (x.seite as number) >= 1
}

function eben(p: Pin): Pin {
  return { ...p, name: typeof p.name === 'string' ? p.name : '', am: typeof p.am === 'string' ? p.am : '' }
}

/**
 * Pins aus dem Text der Datei. Fehlt die Datei oder ist sie leer: keine Pins. Ist sie unlesbar: null, damit niemand
 * sie mit einer leeren Liste überschreibt. Ungültige Einträge und doppelte Seiten fallen weg.
 */
export function liesPins(text: string | undefined | null): Pin[] | null {
  if (text === undefined || text === null || !text.trim()) return []
  let roh: unknown
  try {
    roh = JSON.parse(text)
  } catch {
    return null
  }
  if (!roh || typeof roh !== 'object' || !Array.isArray((roh as { pins?: unknown }).pins)) return null
  return ohneDoppelte(((roh as { pins: unknown[] }).pins.filter(gueltig) as Pin[]).map(eben))
}

export function pinsText(pins: Pin[]): string {
  return JSON.stringify({ pins }, null, 2) + '\n'
}

const gleicheSeite = (a: Pick<Pin, 'quelle' | 'seite'>, b: Pick<Pin, 'quelle' | 'seite'>) => a.quelle === b.quelle && a.seite === b.seite

function ohneDoppelte(pins: Pin[]): Pin[] {
  const aus: Pin[] = []
  for (const p of pins) if (!aus.some((a) => a.id === p.id || gleicheSeite(a, p))) aus.push(p)
  return aus
}

/** Der Pin dieser Seite, falls sie angepinnt ist */
export function pinVon(pins: Pin[], quelle: string, seite: number): Pin | undefined {
  return pins.find((p) => gleicheSeite(p, { quelle, seite }))
}

/** Vorbelegter Name: Titel und Seite, z. B. „Elektrotechnik 1 S. 12“ */
export function pinName(titel: string, seite: number): string {
  const t = titel.trim()
  return t ? `${t} S. ${seite}` : `S. ${seite}`
}

/** Hängt einen Pin an; ist die Seite schon angepinnt, bleibt alles, wie es ist */
export function pinne(pins: Pin[], neu: Pin): Pin[] {
  return pinVon(pins, neu.quelle, neu.seite) ? pins : [...pins, neu]
}

export function loesePin(pins: Pin[], id: string): Pin[] {
  return pins.filter((p) => p.id !== id)
}

export function benennePin(pins: Pin[], id: string, name: string): Pin[] {
  const n = name.trim()
  return pins.map((p) => (p.id === id && n && n !== p.name ? { ...p, name: n } : p))
}

/** Zurücklegen nach „Rückgängig“: an die alte Stelle, sofern die Seite nicht inzwischen wieder angepinnt ist */
export function legePinZurueck(pins: Pin[], pin: Pin, stelle: number): Pin[] {
  if (pins.some((p) => p.id === pin.id || gleicheSeite(p, pin))) return pins
  const i = Math.max(0, Math.min(stelle, pins.length))
  return [...pins.slice(0, i), pin, ...pins.slice(i)]
}

/**
 * Zwei Fassungen der Datei vereinigen (Konfliktkopie, Grundlagen 8): alle Einträge beider Seiten nach `id`, die
 * eigene Reihenfolge zuerst, dann die neuen der anderen; je Seite ein Eintrag (der eigene gewinnt). null, wenn eine
 * Seite unlesbar ist.
 */
export function vereinigePins(eigen: string, andere: string): string | null {
  const a = liesPins(eigen)
  const b = liesPins(andere)
  if (!a || !b) return null
  return pinsText(ohneDoppelte([...a, ...b]))
}
