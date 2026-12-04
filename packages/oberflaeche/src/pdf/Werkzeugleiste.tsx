import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { FARBEN, type Farbe } from '@rl/kern'
import type { Werkzeug } from './Tinte'
import { Funktionsleiste, type Funktion } from '../Funktionsleiste'
import { Symbol } from '../Symbol'
import { MARKIER_ARTEN, setzeMarkierArt, useMarkierArt, type MarkierArt } from '../markierArt'

const STIFTE: { farbe: Farbe; name: string }[] = [
  { farbe: 'alltag', name: 'Alltag' },
  { farbe: 'wichtig', name: 'Wichtig' },
  { farbe: 'ergaenzung', name: 'Ergänzung' }
]

/** Was jedes Werkzeug tut (Nils 2026-11-15); steht im Hinweis des Knopfs */
const HINWEIS: Record<Werkzeug, string> = {
  lesen: 'Finger scrollt, der Stift schreibt',
  stift: 'Schreiben',
  markieren: 'Rechteck ziehen; eine Markierung antippen zum Bearbeiten, halten und ziehen zum Verschieben',
  radierer: 'Striche sofort; Markierungen, Randmarken und Bilder durch Halten löschen. Mit dem Stift: einfach umdrehen'
}

/** Kürzel am PC: ein Buchstabe wählt das Werkzeug, solange man nicht in ein Textfeld schreibt */
const KUERZEL: Record<string, Werkzeug> = { l: 'lesen', s: 'stift', r: 'radierer' }
/** Kürzel der Arten des Markierens (M, K, C): wählen Markieren samt Art */
const ART_KUERZEL: Record<string, MarkierArt> = Object.fromEntries(MARKIER_ARTEN.map((a) => [a.taste, a.art]))

/** Bis 720 px steht die Leiste unten (Handy): dort ein Eintrag „Markieren“, die Arten öffnet ein zweites Antippen */
const SCHMAL = '(max-width: 720px)'
function useSchmal() {
  const [schmal, setSchmal] = useState(() => matchMedia(SCHMAL).matches)
  useEffect(() => {
    const m = matchMedia(SCHMAL)
    const neu = () => setSchmal(m.matches)
    m.addEventListener('change', neu)
    return () => m.removeEventListener('change', neu)
  }, [])
  return schmal
}

/**
 * Werkzeuge für Skript und Buch, in der Funktionsleiste „Linie“: am Handy unten, am PC als Glaspille oben,
 * links oder rechts (Einstellung je Gerät, `data-leiste`). Steht im Fluss der Kopfzeile über dem Skript
 * (`plan-leiste`), damit sie dort zwischen Inhaltsverzeichnis und Seitenzahl sitzt. Bei Stift und Markieren stehen die Farben darüber. Die Farben haben Namen, damit sie überall
 * dasselbe bedeuten. „Bild“ legt Fotos oder Bilder ins Buch (am Handy bietet die Auswahl auch die Kamera an).
 */
export function Werkzeugleiste({
  werkzeug,
  farbe,
  onWerkzeug,
  onFarbe,
  onBilder,
  onEinfuegen,
  onPins
}: {
  werkzeug: Werkzeug
  farbe: Farbe
  onWerkzeug: (w: Werkzeug) => void
  onFarbe: (f: Farbe) => void
  onBilder?: (dateien: File[]) => void
  /** nur mit etwas in der Ablage (Kopieren, Lernen 1.12): die Kopie ins Buch legen */
  onEinfuegen?: () => void
  /** „Angepinnt“ (Lernen 1.15): Liste der angepinnten Seiten neben diesem Knopf öffnen */
  onPins?: (knopf?: HTMLElement) => void
}) {
  const bild = useRef<HTMLInputElement>(null)
  const art = useMarkierArt()
  const schmal = useSchmal()
  // Handy: Arten statt Farben über der Leiste, bis eine gewählt ist
  const [artenOffen, setArtenOffen] = useState(false)
  useEffect(() => {
    if (werkzeug !== 'markieren' || !schmal) setArtenOffen(false)
  }, [werkzeug, schmal])
  const waehleArt = (a: MarkierArt) => {
    setzeMarkierArt(a)
    setArtenOffen(false)
    onWerkzeug('markieren')
  }
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      const k = e.key.toLowerCase()
      const a = ART_KUERZEL[k]
      if (a) {
        setzeMarkierArt(a)
        onWerkzeug('markieren')
      }
      const w = KUERZEL[k]
      if (w) onWerkzeug(w)
    }
    addEventListener('keydown', taste)
    return () => removeEventListener('keydown', taste)
  }, [onWerkzeug])

  const werkzeugFn = (w: Werkzeug, titel: string, k: string): Funktion => ({
    id: w,
    titel,
    symbol: w,
    aktiv: werkzeug === w,
    tun: () => onWerkzeug(w),
    hinweis: `${titel} (Taste ${k.toUpperCase()}). ${HINWEIS[w]}`
  })
  // Markieren aufgeteilt (Nils 2026-12-04): am PC je Art ein Knopf nebeneinander, am Handy einer für die gewählte Art
  const artFn = (a: (typeof MARKIER_ARTEN)[number]): Funktion => ({
    id: a.art === 'baustein' ? 'markieren' : `art-${a.art}`,
    titel: a.titel,
    symbol: a.symbol,
    aktiv: werkzeug === 'markieren' && art === a.art,
    tun: () => waehleArt(a.art),
    hinweis: `${a.titel} (Taste ${a.taste.toUpperCase()}). ${a.hinweis}`
  })
  const gewaehlteArt = MARKIER_ARTEN.find((a) => a.art === art) ?? MARKIER_ARTEN[0]
  const markierFns: Funktion[] = schmal
    ? [
        {
          ...artFn(gewaehlteArt),
          id: 'markieren',
          aktiv: werkzeug === 'markieren',
          tun: () => (werkzeug === 'markieren' ? setArtenOffen((o) => !o) : onWerkzeug('markieren')),
          hinweis: `${gewaehlteArt.titel}. ${gewaehlteArt.hinweis}. Noch einmal antippen: Markieren, Lernkarte oder Kopieren wählen`
        }
      ]
    : MARKIER_ARTEN.map(artFn)
  const funktionen: Funktion[] = [werkzeugFn('lesen', 'Lesen', 'l'), werkzeugFn('stift', 'Stift', 's'), ...markierFns, werkzeugFn('radierer', 'Radierer', 'r')]
  if (onEinfuegen) funktionen.push({ id: 'einfuegen', titel: 'Einfügen', symbol: 'einfuegen', tun: onEinfuegen, hinweis: 'Einfügen: die kopierte Stelle an die zuletzt angetippte Stelle legen, sonst ans Ende des Buchs (Strg+V)' })
  if (onPins) funktionen.push({ id: 'angepinnt', titel: 'Angepinnt', symbol: 'pin', tun: onPins, hinweis: 'Angepinnt: vielgenutzte Seiten (Formeln, Aufgaben, Lösungen) öffnen oder diese Seite anpinnen' })
  if (onBilder) funktionen.push({ id: 'bild', titel: 'Bild', symbol: 'foto', tun: () => bild.current?.click(), hinweis: 'Foto, Screenshot oder Bild ins Buch legen (am PC auch mit Strg+V)' })

  const alltagSchwarz = farbe === 'alltag_schwarz'
  const arten = artenOffen ? (
    <div className="fl-farben fl-arten" role="group" aria-label="Was ein Rechteck ergibt">
      {MARKIER_ARTEN.map((a) => (
        <button type="button" key={a.art} className={`fl-farbe${art === a.art ? ' aktiv' : ''}`} aria-pressed={art === a.art} onClick={() => waehleArt(a.art)} title={a.hinweis}>
          <Symbol name={a.symbol} groesse={18} />
          <span className="fl-farbe-name">{a.titel}</span>
        </button>
      ))}
    </div>
  ) : null
  const farben = arten ?? (
    werkzeug === 'stift' || werkzeug === 'markieren' ? (
      <div className="fl-farben" role="group" aria-label="Farbe">
        {STIFTE.map((s) => {
          const an = farbe === s.farbe || (s.farbe === 'alltag' && alltagSchwarz)
          return (
            <button
              type="button"
              key={s.farbe}
              className={`fl-farbe${an ? ' aktiv' : ''}`}
              aria-pressed={an}
              onClick={() => onFarbe(s.farbe === 'alltag' && farbe === 'alltag' ? 'alltag_schwarz' : s.farbe)}
              title={s.farbe === 'alltag' ? 'Alltag: zweiter Tipp wechselt zwischen Blau und Schwarz' : s.name}
            >
              <span className="punkt" style={{ '--punkt': s.farbe === 'alltag' && alltagSchwarz ? FARBEN.alltag_schwarz : FARBEN[s.farbe] } as CSSProperties} />
              <span className="fl-farbe-name">{s.name}</span>
            </button>
          )
        })}
      </div>
    ) : null
  )

  return (
    <>
      <Funktionsleiste name="Werkzeuge" funktionen={funktionen} oben={farben} werkzeuge />
      {onBilder && (
        <input
          ref={bild}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            onBilder(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      )}
    </>
  )
}
