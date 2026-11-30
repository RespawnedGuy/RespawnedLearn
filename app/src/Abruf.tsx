import { useEffect, useRef, useState } from 'react'
import type { Farbe } from '@rl/kern'
import { ortLink, TintenEbene, useDaten } from '@rl/oberflaeche'
import { Inhalt } from './Inhalt'
import { rueckmeldung, schriftBild, type Rueckmeldung } from './ki'

/** Was auf der Schreibfläche steht: Handschrift (über `huelle`, `striche` zählt sie) und Getipptes */
export interface Abruf {
  huelle: React.RefObject<HTMLDivElement | null>
  text: string
  setText: (t: string) => void
  striche: number
  setStriche: (n: number) => void
}

export function useAbruf(): Abruf {
  const huelle = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [striche, setStriche] = useState(0)
  return { huelle, text, setText, striche, setStriche }
}

/** Hat man etwas geschrieben oder getippt? Nur dann steht die eigene Antwort neben der Lösung. */
export const hatAntwort = (a: Abruf) => a.striche > 0 || a.text.trim().length > 0

/**
 * Schreibfläche zum Abrufen: Stift (wird nicht gespeichert, es zählt das Abrufen selbst) oder getippt.
 * Radieren geht auch ohne Stiftrückseite. `format` ist Höhe/Breite, für Rechenwege höher.
 * `fest` (nach dem Aufdecken): die Fläche bleibt stehen, damit die Handschrift nicht verloren geht, nimmt aber keine
 * Eingabe mehr an; gezeigt wird nur, was man geschrieben oder getippt hat (Nils 2026-11-30: zum Vergleich mit der Lösung).
 */
export function Abrufflaeche({ abruf, hinweis, format = 0.32, fest }: { abruf: Abruf; hinweis?: string; format?: number; fest?: boolean }) {
  const [radieren, setRadieren] = useState(false)
  const [tippen, setTippen] = useState(false)
  const [leer, setLeer] = useState(0)
  const [farbe] = useState<Farbe>('alltag')
  const { huelle, setStriche } = abruf
  // Striche zählen, auch nach Radieren und Leeren; die Tintenebene speichert flüchtige Striche nirgends
  useEffect(() => {
    const el = huelle.current
    if (!el) return
    const zaehle = () => setStriche(el.querySelectorAll('path').length)
    zaehle()
    const beob = new MutationObserver(zaehle)
    beob.observe(el, { childList: true, subtree: true })
    return () => beob.disconnect()
  }, [huelle, setStriche])
  const getippt = abruf.text.trim()
  return (
    <div className={`schreibflaeche-huelle${fest ? ' fest' : ''}`}>
      {hinweis && !fest && <span className="klein-leise">{hinweis}</span>}
      {/* die Handschrift bleibt beim Tippen und nach dem Aufdecken erhalten, sie wird nur versteckt */}
      <div
        ref={abruf.huelle}
        className="schreibflaeche pdf-seite zeichnen"
        inert={fest}
        aria-label={fest ? 'Deine Handschrift' : undefined}
        role={fest ? 'img' : undefined}
        style={{ aspectRatio: `1 / ${format}`, display: (fest ? !abruf.striche : tippen) ? 'none' : undefined }}
      >
        <TintenEbene key={leer} pfad="" format={format} werkzeug={radieren ? 'radierer' : 'stift'} farbe={farbe} fluechtig />
      </div>
      {fest && getippt && (
        <div className="abruf-text fest">
          <Inhalt text={getippt} />
        </div>
      )}
      {fest ? null : tippen && <textarea className="abruf-text" rows={Math.max(3, Math.round(format * 12))} value={abruf.text} onChange={(e) => abruf.setText(e.target.value)} placeholder="Deine Antwort" autoFocus />}
      {!fest && (
      <div className="schreib-werkzeug" role="toolbar" aria-label="Schreibfläche">
        {!tippen && (
          <>
            {/* Werkzeugwahl als Segmente: eine Form, das gewählte ist hervorgehoben */}
            <span className="segmente klein">
              <button type="button" className={!radieren ? 'aktiv' : ''} onClick={() => setRadieren(false)} aria-pressed={!radieren}>
                Stift
              </button>
              <button type="button" className={radieren ? 'aktiv' : ''} onClick={() => setRadieren(true)} aria-pressed={radieren}>
                Radierer
              </button>
            </span>
            <span style={{ flex: 1 }} />
            <button type="button" className="knopf klein still" onClick={() => setLeer(leer + 1)}>
              Leeren
            </button>
          </>
        )}
        <button type="button" className="knopf klein still" onClick={() => setTippen(!tippen)}>
          {tippen ? 'Schreiben' : 'Tippen'}
        </button>
      </div>
      )}
    </div>
  )
}

/**
 * Schreibfläche und Lösung als eine Einheit. Vor dem Aufdecken nur die Fläche; danach „Deine Antwort“ neben der
 * Lösung (am PC nebeneinander, am Handy untereinander, die eigene zuerst). Ohne eigene Antwort nur die Lösung.
 * Die Fläche bleibt dabei dieselbe, sonst wäre die Handschrift weg.
 */
export function AbrufMitLoesung({
  abruf,
  offen,
  loesung,
  hinweis,
  format
}: {
  abruf: Abruf
  offen: boolean
  /** null: Lösung gerade nicht zeigen (z. B. beim Bearbeiten der Karte) */
  loesung: React.ReactNode
  hinweis?: string
  format?: number
}) {
  const zwei = offen && hatAntwort(abruf)
  return (
    <div className={`vergleich${zwei ? ' zwei' : ''}`}>
      <section className="vergleich-eigen" aria-label={zwei ? 'Deine Antwort' : undefined} hidden={offen && !zwei}>
        {zwei && <span className="rueckmeldung-titel">Deine Antwort</span>}
        <Abrufflaeche abruf={abruf} hinweis={hinweis} format={format} fest={offen} />
      </section>
      {offen && loesung !== null && (
        <section className="antwort" aria-label="Lösung">
          {zwei && <span className="rueckmeldung-titel">Lösung</span>}
          {loesung}
        </section>
      )}
    </div>
  )
}

const URTEIL: Record<Rueckmeldung['urteil'], string> = { richtig: 'Stimmt', teilweise: 'Teilweise', falsch: 'Noch nicht', leer: 'Nichts zu lesen' }

/**
 * KI-Rückmeldung auf die eigene Antwort: was stimmt, was fehlt, der erste Fehler und ein nächster Schritt,
 * ohne die Lösung zu verraten. Danach kann man es noch einmal versuchen und erneut prüfen lassen.
 */
export function KiRueckmeldung({
  abruf,
  art,
  frage,
  muster,
  knopf = 'Rückmeldung',
  fest,
  extra
}: {
  abruf: Abruf
  art: string
  frage: string
  muster: string
  knopf?: string
  /** nach dem Aufdecken: nur noch die letzte Rückmeldung zeigen, ohne Knopf */
  fest?: boolean
  /** weitere Knöpfe in derselben Reihe */
  extra?: React.ReactNode
}) {
  const { speicher } = useDaten()
  const [zustand, setZustand] = useState<'ruht' | 'laeuft' | 'fehler'>('ruht')
  const [r, setR] = useState<Rueckmeldung | null>(null)
  const [fehler, setFehler] = useState('')
  const ab = useRef<AbortController | null>(null)
  useEffect(() => () => ab.current?.abort(), [])

  const pruefe = async () => {
    ab.current?.abort()
    ab.current = new AbortController()
    setZustand('laeuft')
    const bild = await schriftBild(abruf.huelle.current).catch(() => null)
    const antwort = await rueckmeldung(speicher, { art, frage, muster, antwort: abruf.text, bild }, ab.current.signal)
    if (ab.current.signal.aborted) return
    if ('problem' in antwort) {
      setFehler(antwort.problem)
      return setZustand('fehler')
    }
    setR(antwort)
    setZustand('ruht')
  }

  return (
    <div className="rueckmeldung-huelle">
      {(!fest || extra) && (
        <div className="rueckmeldung-knoepfe">
          {!fest && (
            <button type="button" className="knopf klein" disabled={zustand === 'laeuft'} onClick={() => void pruefe()}>
              {zustand === 'laeuft' ? 'Die KI liest deine Antwort …' : r ? 'Nochmal prüfen' : knopf}
            </button>
          )}
          {extra}
          {zustand === 'fehler' && !fest && (
            <span className="klein-leise">
              {fehler} {/Einstellungen/.test(fehler) && <a href={ortLink('einstellungen')}>Zu den Einstellungen</a>}
            </span>
          )}
        </div>
      )}
      {r && zustand !== 'laeuft' && (
        <div className={`rueckmeldung ${r.urteil}`}>
          <b>{URTEIL[r.urteil]}</b>
          {r.gelesen && <span className="klein-leise">Gelesen: {r.gelesen}</span>}
          <Liste titel="Stimmt" punkte={r.richtig} />
          <Liste titel="Fehlt" punkte={r.fehlt} />
          <Liste titel="Fehler" punkte={r.fehler} />
          {r.tipp && (
            <div>
              <span className="rueckmeldung-titel">Nächster Schritt</span>
              <Inhalt text={r.tipp} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Liste({ titel, punkte }: { titel: string; punkte: string[] }) {
  if (!punkte.length) return null
  return (
    <div>
      <span className="rueckmeldung-titel">{titel}</span>
      <Inhalt text={punkte.map((p) => `- ${p}`).join('\n')} />
    </div>
  )
}
