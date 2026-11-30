// Liste „Angepinnt“ (Lernen 1.15): geht neben dem Knopf auf (Werkzeugleiste, Funktionsleiste oder Kopf). Oben „Diese
// Seite anpinnen“, darunter die Pins: antippen öffnet das Fenster, ✎ benennt um, ✕ löst (mit Rückgängig).
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { pinVon, type Pin } from '@rl/kern'
import { Symbol, useDaten } from '@rl/oberflaeche'
import { benennePinIn, loesePinMitMeldung, oeffnePin, pinneSeite, pinsIn, schliessePinListe, usePinStand } from './pinsDaten'

/** Lage der Liste: unter dem Knopf, oder darüber, wenn er in der unteren Hälfte sitzt (Handy: Leiste unten) */
function lage(anker: DOMRect | null): CSSProperties {
  const breite = Math.min(340, innerWidth - 16)
  if (!anker) return { top: 64, right: 8, width: breite }
  const links = Math.max(8, Math.min(anker.left + anker.width / 2 - breite / 2, innerWidth - breite - 8))
  return anker.top > innerHeight / 2 ? { left: links, bottom: innerHeight - anker.top + 8, width: breite } : { left: links, top: anker.bottom + 8, width: breite }
}

export function AngepinntListe() {
  const { liste, seite } = usePinStand()
  if (!liste) return null
  return <Liste anker={liste.anker} seite={seite} />
}

function Liste({ anker, seite }: { anker: DOMRect | null; seite: ReturnType<typeof usePinStand>['seite'] }) {
  const { speicher, bestand } = useDaten()
  const pins = pinsIn(bestand)
  const ref = useRef<HTMLDivElement>(null)
  const [umbenennen, setUmbenennen] = useState<string | null>(null)
  const schonDa = seite ? pinVon(pins, seite.quelle, seite.seite) : undefined

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('button')?.focus()
    const taste = (e: KeyboardEvent) => e.key === 'Escape' && (e.stopPropagation(), schliessePinListe())
    // Tippen daneben schließt; der Knopf „Angepinnt“ selbst schaltet um und wird darum übergangen
    const daneben = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null
      if (ref.current?.contains(t) || t?.closest('[data-pins-knopf], [data-fn="angepinnt"]')) return
      schliessePinListe()
    }
    addEventListener('keydown', taste, true)
    addEventListener('pointerdown', daneben, true)
    return () => {
      removeEventListener('keydown', taste, true)
      removeEventListener('pointerdown', daneben, true)
    }
  }, [])

  return (
    <div ref={ref} className="pin-liste schwebe" style={lage(anker)} role="dialog" aria-label="Angepinnte Seiten">
      <div className="pin-liste-kopf">
        <strong>Angepinnt</strong>
        <button type="button" className="knopf symbol-knopf still" aria-label="Schließen" title="Schließen" onClick={schliessePinListe}>
          <Symbol name="zu" groesse={18} />
        </button>
      </div>
      {seite &&
        (schonDa ? (
          <p className="klein-leise pin-hinweis">S. {seite.seite} ist schon angepinnt.</p>
        ) : (
          <button type="button" className="knopf haupt pin-anpinnen" onClick={() => void pinneSeite(speicher, seite)}>
            <Symbol name="pin" groesse={18} /> Diese Seite anpinnen (S. {seite.seite})
          </button>
        ))}
      {pins.length === 0 ? (
        <p className="klein-leise pin-hinweis">Noch nichts angepinnt. Öffne eine Seite mit Formeln, Aufgaben oder Lösungen und pinne sie hier an.</p>
      ) : (
        <ul className="pin-zeilen">
          {pins.map((p) => (
            <PinZeile key={p.id} pin={p} umbenennen={umbenennen === p.id} onUmbenennen={(an) => setUmbenennen(an ? p.id : null)} onLoesen={() => void loesePinMitMeldung(speicher, bestand, p)} onName={(n) => void benennePinIn(speicher, p.id, n)} />
          ))}
        </ul>
      )}
    </div>
  )
}

function PinZeile({ pin, umbenennen, onUmbenennen, onLoesen, onName }: { pin: Pin; umbenennen: boolean; onUmbenennen: (an: boolean) => void; onLoesen: () => void; onName: (n: string) => void }) {
  const { bestand } = useDaten()
  const quelle = bestand.dokumente.get(pin.quelle)
  const unter = quelle ? `${quelle.titel} · S. ${pin.seite}` : 'Quelle fehlt'
  return (
    <li className={`pin-zeile${quelle ? '' : ' fehlt'}`}>
      {umbenennen ? (
        <input
          className="eingabe"
          autoFocus
          defaultValue={pin.name}
          aria-label="Name des Pins"
          onBlur={(e) => {
            onName(e.target.value)
            onUmbenennen(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') {
              e.stopPropagation()
              onUmbenennen(false)
            }
          }}
        />
      ) : (
        <button type="button" className="pin-oeffnen" disabled={!quelle} onClick={() => oeffnePin(pin)} title={quelle ? 'Öffnen' : 'Das Skript oder Buch liegt nicht im Datenordner'}>
          <span className="pin-name">{pin.name || unter}</span>
          <span className="klein-leise">{unter}</span>
        </button>
      )}
      <button type="button" className="knopf symbol-knopf still" aria-label={`${pin.name} umbenennen`} title="Umbenennen" onClick={() => onUmbenennen(true)}>
        <Symbol name="stift" groesse={16} />
      </button>
      <button type="button" className="knopf symbol-knopf still" aria-label={`${pin.name} lösen`} title="Lösen" onClick={onLoesen}>
        <Symbol name="zu" groesse={16} />
      </button>
    </li>
  )
}
