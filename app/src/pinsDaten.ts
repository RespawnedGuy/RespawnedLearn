// Angepinnte Seiten (Vertrag Lernen 1.15): lesen aus dem Bestand, schreiben über `speicher.aendere` (atomar, nur auf
// bekanntem Stand) und der Zustand der Oberfläche: welche Seite gerade offen ist, ob die Liste offen ist, welcher Pin im
// Fenster steht. Der Zustand gilt für die ganze App, damit das Fenster beim Wechsel der Ansicht offen bleibt.
import { useSyncExternalStore } from 'react'
import { benennePin, legePinZurueck, liesPins, loesePin, pfade, pinName, pinne, pinsText, ulid, type Bestand, type Pin } from '@rl/kern'
import { melde, type Speicher } from '@rl/oberflaeche'

/** Pins aus dem Datenordner; eine unlesbare Datei zeigt keine Pins (und wird nicht überschrieben) */
export function pinsIn(bestand: Bestand): Pin[] {
  return liesPins(bestand.texte.get(pfade.angepinnt())) ?? []
}

/** Ändert die Liste; ist die Datei unlesbar, bleibt sie stehen und die App sagt es */
async function aenderePins(speicher: Speicher, f: (pins: Pin[]) => Pin[]): Promise<boolean> {
  let ok = true
  await speicher.aendere(pfade.angepinnt(), (alt) => {
    const pins = liesPins(alt)
    if (!pins) {
      ok = false
      return alt
    }
    const neu = f(pins)
    return neu === pins ? alt : pinsText(neu)
  })
  if (!ok) melde('Die Liste der angepinnten Seiten ist beschädigt und bleibt unverändert (Einstellungen › Konflikte).')
  return ok
}

export async function pinneSeite(speicher: Speicher, s: { quelle: string; seite: number; titel: string }): Promise<void> {
  const pin: Pin = { id: ulid(), quelle: s.quelle, seite: s.seite, name: pinName(s.titel, s.seite), am: new Date().toISOString() }
  if (await aenderePins(speicher, (pins) => pinne(pins, pin))) melde(`S. ${s.seite} ist angepinnt.`)
}

export async function loesePinMitMeldung(speicher: Speicher, bestand: Bestand, pin: Pin): Promise<void> {
  const stelle = pinsIn(bestand).findIndex((p) => p.id === pin.id)
  if (!(await aenderePins(speicher, (pins) => loesePin(pins, pin.id)))) return
  melde(`„${pin.name}“ ist gelöst.`, () => void aenderePins(speicher, (pins) => legePinZurueck(pins, pin, stelle)))
}

export function benennePinIn(speicher: Speicher, id: string, name: string): Promise<boolean> {
  return aenderePins(speicher, (pins) => benennePin(pins, id, name))
}

// ── Zustand der Oberfläche ─────────────────────────────────────────────────────────────────────────────────────────

export interface OffeneSeite {
  quelle: string
  seite: number
  titel: string
}

interface PinStand {
  /** Seite, die gerade in Skript oder Buch sichtbar ist (für „Diese Seite anpinnen“) */
  seite: OffeneSeite | null
  /** Liste offen, neben diesem Knopf */
  liste: { anker: DOMRect | null } | null
  /** Pin im Fenster */
  fenster: Pin | null
}

let stand: PinStand = { seite: null, liste: null, fenster: null }
const hoerer = new Set<() => void>()
function setze(neu: Partial<PinStand>) {
  stand = { ...stand, ...neu }
  hoerer.forEach((h) => h())
}

export function usePinStand(): PinStand {
  return useSyncExternalStore(
    (h) => {
      hoerer.add(h)
      return () => hoerer.delete(h)
    },
    () => stand
  )
}

export function meldeOffeneSeite(s: OffeneSeite | null) {
  const a = stand.seite
  if (a === s || (a && s && a.quelle === s.quelle && a.seite === s.seite && a.titel === s.titel)) return
  setze({ seite: s })
}

/** Knopf „Angepinnt“: Liste öffnen oder, wenn sie schon offen ist, schließen */
export function umschaltePinListe(knopf?: HTMLElement) {
  setze({ liste: stand.liste ? null : { anker: knopf?.getBoundingClientRect() ?? null } })
}

export function schliessePinListe() {
  if (stand.liste) setze({ liste: null })
}

export function oeffnePin(pin: Pin) {
  setze({ fenster: pin, liste: null })
}

export function schliessePin() {
  setze({ fenster: null })
}

/** nur für Tests */
export function pinStandZuruecksetzen() {
  setze({ seite: null, liste: null, fenster: null })
}
