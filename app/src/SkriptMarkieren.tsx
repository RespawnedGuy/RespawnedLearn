// Markieren im Skript: Rechteck oder angetippte Markierung → dasselbe Menü wie im Notizbuch (Baustein, Lernkarte,
// Kopieren, Erklären), Rahmen zum Verschieben, Löschen durch Halten. Herausgelöst aus Sammeln.tsx, damit der Übungsplatz
// und das Fenster einer angepinnten Seite (Lernen 1.15) genau gleich markieren (Nils' Grundsatz: gleiche Bedienung).
import { useEffect, useState, type ReactNode } from 'react'
import { eingabeVon, kurzId, liesBausteinText, liesMarken, markeAn, pfade, sichtbareMarken, type Bereich, type Eintrag, type Farbe, type Marke } from '@rl/kern'
import { ausschnitt, markierArt, melde, useDaten, type SeitenTreffer, type Werkzeug } from '@rl/oberflaeche'
import { karteAusStelle, korrigiereFrage, setzeBereich } from './wissen'
import { frageVorschlagen, korrigiere } from './ki'
import { Inhalt } from './Inhalt'
import { ErklaerFenster } from './Erklaeren'
import { BausteinMenue, karteVon } from './BausteinMenue'
import { AndockMenue, andockSchluessel } from './AndockMenue'
import { MarkeRahmen, type Uebernahme } from './MarkeRahmen'
import { loescheMarkierungMitMeldung } from './loeschen'
import { useEntfLoescht } from './entf'
import { kopiere, useKopierTaste, verhaeltnisVon } from './kopieren'

export const FARBE_MARKE: Partial<Record<Farbe, string>> = { wichtig: 'wichtig', ergaenzung: 'ergaenzung' }

export interface SkriptMarkieren {
  /** sichtbare Markierungen des Skripts (weggelegte zeichnet die App nicht, Lernen 1.11) */
  marken: Marke[]
  gewaehlt: string | null
  haltZiel: string | null
  treffen: SeitenTreffer
  onRechteck: (nr: number, bereich: Bereich, punkt: { x: number; y: number }) => void
  /** Rahmen, Auswahl und Menü auf dieser Seite (in `zusatz` der PdfAnsicht) */
  anSeite: (nr: number) => ReactNode
  /** Erklär-Fenster der KI, falls offen */
  fenster: ReactNode
}

export function useSkriptMarkieren({
  quelle,
  werkzeug,
  farbe,
  nachNeuerMarke,
  bausteinTitel = 'Baustein: findet sich in allen Skripten wieder'
}: {
  quelle: Eintrag
  werkzeug: Werkzeug
  farbe: Farbe
  /** eine neue Markierung ist gespeichert (Übungsplatz: auch ins aktive Notizbuch) */
  nachNeuerMarke?: (m: { seite: number; bereich: Bereich; marke: string }) => void
  bausteinTitel?: string
}): SkriptMarkieren {
  const { speicher, bestand } = useDaten()
  // Gezogenes Rechteck oder angetippte Markierung (`marke`); beides öffnet dasselbe Menü wie im Notizbuch
  const [auswahl, setAuswahl] = useState<{ seite: number; bereich: Bereich; punkt?: { x: number; y: number }; marke?: Marke } | null>(null)
  const [modus, setModus] = useState<'wahl' | 'frage' | 'erklaeren'>('wahl')
  // in der Tinte 0,4 s gehalten: der Rahmen übernimmt den Zeiger; Markierung, die gleich gelöscht wird
  const [uebernahme, setUebernahme] = useState<Uebernahme | null>(null)
  const [haltZiel, setHaltZiel] = useState<string | null>(null)
  const [titel, setTitel] = useState('')
  // Name und Schlagworte des Bausteins (Vertrag Lernen 1.8)
  const [name, setName] = useState('')
  useEffect(() => {
    setName(auswahl?.marke ? eingabeVon(liesBausteinText(auswahl.marke.text)) : '')
  }, [auswahl])
  // Vorschlag der KI für die Frage einer Lernkarte (null = noch keiner, '' = keiner zu haben)
  const [vorschlag, setVorschlag] = useState<string | null>(null)
  // Bearbeiten gehört zum Werkzeug Markieren: Wer wechselt, schließt Rahmen und Menü (der Radierer träfe sonst den Rahmen)
  useEffect(() => {
    if (werkzeug !== 'markieren') setAuswahl((a) => (modus === 'erklaeren' ? a : null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [werkzeug])
  useEntfLoescht(
    auswahl?.marke
      ? () => {
          const id = auswahl.marke!.id
          setAuswahl(null)
          void loescheMarkierungMitMeldung(speicher, bestand.texte, quelle.id, id)
        }
      : null
  )
  const marken = sichtbareMarken(liesMarken(bestand.texte.get(pfade.marken('lernen', quelle.id)) ?? ''))

  // Lernkarte: sobald die Frage gefragt ist, schlägt die KI eine vor (im Hintergrund, Tippen geht weiter)
  const bereich = auswahl?.bereich
  const auswahlSeite = auswahl?.seite ?? 1
  useEffect(() => {
    setVorschlag(null)
    if (modus !== 'frage' || !bereich) return
    const ab = new AbortController()
    void frageVorschlagen(speicher, quelle, auswahlSeite, bereich, ab.signal).then((f) => !ab.signal.aborted && setVorschlag(f ?? ''))
    return () => ab.abort()
  }, [modus, bereich, speicher, quelle, auswahlSeite])

  // Kopieren (Lernen 1.12): die Stelle in die Ablage, eingefügt wird im Notizbuch an der angetippten Stelle. Eine neue
  // Stelle wird dabei als Baustein gemerkt, sonst hätte die ✦-Marke im Buch nichts, worauf sie zeigt.
  // `stelle`: gleich nach dem Rechteck in der Art „Kopieren“, ohne Menü
  const kopieren = async (stelle = auswahl) => {
    if (!stelle) return
    const { seite: s, bereich, marke: alt } = stelle
    const markeId = alt?.id ?? kurzId()
    if (!alt || eingabeVon(liesBausteinText(alt.text)) !== name.trim())
      await karteAusStelle(speicher, { quelle, seite: s, bereich, art: 'nur', titel: 'Stelle', farbe: FARBE_MARKE[farbe] ?? null, markeId, name: stelle === auswahl ? name : '' })
    const src = await ausschnitt(speicher, String(quelle.felder.datei ?? ''), s, bereich, 600)
    kopiere({ anhang: quelle.id, seite: s, bereich, marke: markeId, verhaeltnis: src ? await verhaeltnisVon(src) : bereich.h / bereich.b })
    setAuswahl(null)
    setModus('wahl')
  }
  useKopierTaste(auswahl && modus === 'wahl' ? () => void kopieren() : null)

  const fertig = async (art: 'frage' | 'nur') => {
    if (!auswahl) return
    const eigen = titel.trim()
    const text = eigen || (art === 'frage' ? vorschlag || 'Was steht hier?' : 'Stelle')
    const alt = auswahl.marke
    // Unverändert wieder zugemacht: nichts schreiben
    if (art === 'nur' && alt && eingabeVon(liesBausteinText(alt.text)) === name.trim()) return setAuswahl(null)
    const markeId = alt?.id ?? kurzId()
    const id = await karteAusStelle(speicher, { quelle, seite: auswahl.seite, bereich: auswahl.bereich, art, titel: text, farbe: FARBE_MARKE[farbe] ?? null, markeId, name })
    if (art === 'nur') melde(name.trim() ? 'Baustein gemerkt' : 'Baustein gemerkt, der Name fehlt noch (Nutzen › Offen)')
    if (art === 'frage') melde('Lernkarte angelegt')
    if (!alt) nachNeuerMarke?.({ seite: auswahl.seite, bereich: auswahl.bereich, marke: markeId })
    // Selbst getippte Fragen: Schreibfehler nachträglich korrigieren, die Karte ist schon da
    if (art === 'frage' && eigen && eigen !== vorschlag) void korrigiere(speicher, eigen).then((neu) => {
        if (neu) void korrigiereFrage(speicher, id, eigen, neu)
      })
    setAuswahl(null)
    setTitel('')
    setModus('wahl')
  }

  const treffen: SeitenTreffer = {
    // gleich wie im Notizbuch (Buch.tsx): Markieren öffnet, hält und verschiebt, der Radierer löscht durch Halten
    treffer: (nr, p) => {
      const t = markeAn(marken.filter((m) => m.seite === nr), p)
      if (!t && auswahl?.marke) setAuswahl(null)
      return t ? { art: 'marke', id: t.marke.id } : null
    },
    onTippen: (nr, t, punkt) => {
      const m = marken.find((x) => x.id === t.id)
      if (!m) return
      setUebernahme(null)
      setAuswahl({ seite: nr, bereich: m.bereich, marke: m, punkt })
      setModus('wahl')
    },
    onAnheben: (nr, t, zeiger) => {
      const m = marken.find((x) => x.id === t.id)
      if (!m) return
      setAuswahl({ seite: nr, bereich: m.bereich, marke: m })
      setModus('wahl')
      setUebernahme(zeiger)
    },
    onLoeschen: (_nr, t) => {
      if (auswahl?.marke?.id === t.id) setAuswahl(null)
      void loescheMarkierungMitMeldung(speicher, bestand.texte, quelle.id, t.id)
    },
    onHaltZiel: (t) => setHaltZiel(t?.id ?? null)
  }

  const anSeite = (nr: number): ReactNode =>
    auswahl?.seite === nr ? (
      <>
        {auswahl.marke && (
          <MarkeRahmen
            bereich={auswahl.bereich}
            farbe={auswahl.marke.farbe}
            uebernimm={uebernahme}
            onFertig={(neu) => {
              const m = auswahl.marke!
              setAuswahl({ ...auswahl, bereich: neu, punkt: undefined, marke: { ...m, bereich: neu } })
              void setzeBereich(speicher, quelle.id, m.id, neu)
            }}
          />
        )}
        {!auswahl.marke && <div className="auswahl" style={{ left: `${auswahl.bereich.x * 100}%`, top: `${auswahl.bereich.y * 100}%`, width: `${auswahl.bereich.b * 100}%`, height: `${auswahl.bereich.h * 100}%` }} />}
        {/* neue Stelle oder andere Markierung: neu andocken und freirücken; beim Verschieben derselben bleibt es stehen */}
        <AndockMenue key={andockSchluessel(auswahl)} bereich={auswahl.bereich}>
          {modus === 'wahl' && (
            <BausteinMenue
              name={name}
              onName={setName}
              onBaustein={() => void fertig('nur')}
              // neues Rechteck (Art Markieren): nur Baustein; Lernkarte und Kopieren sind eigene Arten in der Leiste
              onLernkarte={auswahl.marke ? () => setModus('frage') : undefined}
              onAbbrechen={() => setAuswahl(null)}
              zurKarte={karteVon(auswahl.marke)}
              bausteinTitel={bausteinTitel}
              onErklaeren={auswahl.marke ? undefined : () => setModus('erklaeren')}
              onKopieren={auswahl.marke ? () => void kopieren() : undefined}
            />
          )}
          {modus === 'frage' && (
            <>
              <input
                className="eingabe frage-eingabe"
                autoFocus
                placeholder="Frage (die Stelle ist die Antwort)"
                value={titel}
                onChange={(e) => setTitel(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void fertig(modus)
                  if (e.key === 'Escape') setAuswahl(null)
                }}
              />
              {vorschlag === null && <div className="klein-leise">KI sucht eine passende Frage …</div>}
              {vorschlag && vorschlag !== titel.trim() && (
                <button type="button" className="ki-vorschlag" onClick={() => setTitel(vorschlag)} title="Vorschlag übernehmen">
                  <span className="klein-leise">Vorschlag (tippen zum Übernehmen)</span>
                  <Inhalt text={vorschlag} />
                </button>
              )}
              <div className="reihe">
                <button type="button" className="knopf haupt klein" onClick={() => void fertig(modus)}>
                  Anlegen
                </button>
                <button type="button" className="knopf still klein" onClick={() => (auswahl.marke ? setModus('wahl') : setAuswahl(null))}>
                  {auswahl.marke ? 'Zurück' : 'Abbrechen'}
                </button>
              </div>
            </>
          )}
        </AndockMenue>
      </>
    ) : null

  const fenster =
    auswahl && modus === 'erklaeren' ? (
      <ErklaerFenster
        quelle={quelle}
        seite={auswahl.seite}
        bereich={auswahl.bereich}
        farbe={FARBE_MARKE[farbe] ?? null}
        onMarke={(marke) => nachNeuerMarke?.({ seite: auswahl.seite, bereich: auswahl.bereich, marke })}
        onZu={(behalten) => {
          // ohne Behalten bleibt die Auswahl stehen, um daraus doch noch eine Karte zu machen
          if (behalten) setAuswahl(null)
          setModus('wahl')
        }}
      />
    ) : null

  return {
    marken,
    gewaehlt: auswahl?.marke?.id ?? null,
    haltZiel,
    treffen,
    // Was das Rechteck ergibt, sagt die gewählte Art des Markierens (Nils 2026-12-04)
    onRechteck: (nr, bereich, punkt) => {
      const art = markierArt()
      if (art === 'kopieren') {
        setAuswahl(null)
        void kopieren({ seite: nr, bereich })
        return
      }
      setAuswahl({ seite: nr, bereich, punkt })
      setModus(art === 'lernkarte' ? 'frage' : 'wahl')
    },
    anSeite,
    fenster
  }
}
