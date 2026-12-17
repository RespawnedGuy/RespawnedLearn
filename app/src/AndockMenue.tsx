// Menü nach dem Markieren, angedockt am Daumenmenü (Nils 2026-12-17: „Koppel solche Fenster direkt ans Daumenmenü“).
// Vorher hing es als Kasten unter der Stelle auf der Seite; beim Scrollen und beim Aufgehen der Tastatur rutschte es
// aus dem Bild. Jetzt steht es fest (Portal in body): am Handy über der Funktionsleiste, bei offener Tastatur über ihr,
// am PC an der Werkzeugpille, im Fenster einer angepinnten Seite an dessen unterem Rand. Auf der Seite bleibt nur ein
// unsichtbarer Platzhalter über der Stelle; liegt die Stelle hinter dem Menü, rückt der Inhalt sie frei.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Bereich } from '@rl/kern'
import { andockArt, andockLage, freiRueckung, scrollVorfahr, type Kasten } from '@rl/oberflaeche'

/** Schlüssel fürs Neu-Andocken: eine Markierung bleibt dieselbe, auch wenn sie verschoben wird */
export const andockSchluessel = (a: { seite?: number; bereich: Bereich; marke?: { id: string } }) =>
  a.marke?.id ?? `${a.seite ?? ''}:${a.bereich.x},${a.bereich.y},${a.bereich.b},${a.bereich.h}`

const kasten = (r: DOMRect): Kasten => ({ oben: r.top, unten: r.bottom, links: r.left, rechts: r.right })

/** Die Leiste, an der das Menü hängt: die sichtbare Funktionsleiste (Handy) bzw. die Werkzeugpille (PC) */
function sichtbareLeiste(): HTMLElement | null {
  for (const f of document.querySelectorAll<HTMLElement>('.funktionsleiste')) {
    const r = f.getBoundingClientRect()
    if (r.width > 0 && r.height > 0 && getComputedStyle(f).visibility !== 'hidden') return f
  }
  return null
}

/** Der Teil des Fensters, den die Tastatur frei lässt */
function sichtFenster(): Kasten {
  const vv = window.visualViewport
  const oben = vv ? vv.offsetTop : 0
  const links = vv ? vv.offsetLeft : 0
  return { oben, links, unten: oben + (vv ? vv.height : window.innerHeight), rechts: links + (vv ? vv.width : window.innerWidth) }
}

export function AndockMenue({
  bereich,
  children,
  onPointerDown
}: {
  /** die markierte Stelle in Anteilen der Seite: darüber liegt der Platzhalter */
  bereich: Bereich
  children: ReactNode
  onPointerDown?: (e: React.PointerEvent) => void
}) {
  const platz = useRef<HTMLSpanElement>(null)
  const menue = useRef<HTMLDivElement>(null)
  const [stil, setStil] = useState<CSSProperties>({ opacity: 0 })

  useLayoutEffect(() => {
    const p = platz.current
    const m = menue.current
    if (!p || !m) return
    const fenster = p.closest<HTMLElement>('.pin-fenster')
    const anker = () => fenster ?? sichtbareLeiste()
    let zuletzt = ''

    const lage = () => {
      const art = andockArt(window.innerWidth, document.documentElement.dataset.leiste, !!fenster)
      const a = anker()
      return andockLage(art, a ? kasten(a.getBoundingClientRect()) : null, sichtFenster(), window.innerHeight)
    }
    const stelle = () => {
      const l = lage()
      const schluessel = JSON.stringify(l)
      if (schluessel === zuletzt) return
      zuletzt = schluessel
      setStil({
        left: l.links,
        width: l.breite,
        maxHeight: l.maxHoehe,
        // ohne Leiste am unteren Rand: über der Gestenleiste bleiben, solange keine Tastatur sie verdeckt
        ...(l.amRand ? { marginBottom: 'max(0px, calc(env(safe-area-inset-bottom, 0px) - var(--tastatur, 0px)))' } : {}),
        ...(l.oben !== null ? { top: l.oben } : { bottom: l.unten! })
      })
    }

    // Die Stelle neben dem Menü sichtbar halten: einmal beim Öffnen, wenn die Tastatur aufgeht und wenn das Menü wächst
    const rueckeFrei = () =>
      requestAnimationFrame(() => {
        // Wo das Menü gleich steht, aus der Rechnung (React hat die neue Lage evtl. noch nicht gezeichnet)
        const l = lage()
        const h = Math.min(m.scrollHeight, l.maxHoehe)
        const oberkante = l.oben ?? window.innerHeight - l.unten! - h
        const menueKasten = { links: l.links, rechts: l.links + l.breite, oben: oberkante, unten: oberkante + h }
        const scroller = scrollVorfahr(p)
        const sicht = sichtFenster()
        const leiste = fenster ? null : sichtbareLeiste()
        let unten = sicht.unten
        let oben = sicht.oben
        if (scroller) {
          const s = scroller.getBoundingClientRect()
          oben = Math.max(oben, s.top)
          unten = Math.min(unten, s.bottom)
        }
        // die Funktionsleiste unten deckt ebenfalls zu (die Pille am PC steht über oder neben dem Inhalt)
        if (leiste && getComputedStyle(leiste).position === 'fixed' && window.innerWidth <= 720) unten = Math.min(unten, leiste.getBoundingClientRect().top)
        const d = freiRueckung(kasten(p.getBoundingClientRect()), menueKasten, { ...sicht, oben, unten })
        if (d === 0) return
        if (scroller) scroller.scrollTop += d
        else window.scrollBy(0, d)
      })

    stelle()
    rueckeFrei()
    // Der Anker kann wandern, ohne dass sich seine Größe ändert (Seitenzahl neben der Pille wird breiter, Pin-Fenster
    // wird gezogen, Scrollen): solange das Menü offen ist, je Bild einmal nachsehen; gesetzt wird nur bei Änderung.
    let bild = requestAnimationFrame(function folge() {
      stelle()
      bild = requestAnimationFrame(folge)
    })
    // Tastatur geht auf oder Menü wächst (KI-Vorschlag): die Stelle wieder freirücken
    const vv = window.visualViewport
    vv?.addEventListener('resize', rueckeFrei)
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(rueckeFrei)
    ro?.observe(m)
    return () => {
      cancelAnimationFrame(bild)
      vv?.removeEventListener('resize', rueckeFrei)
      ro?.disconnect()
    }
  }, [])

  return (
    <>
      <span
        ref={platz}
        className="andock-stelle"
        aria-hidden="true"
        style={{ left: `${bereich.x * 100}%`, top: `${bereich.y * 100}%`, width: `${bereich.b * 100}%`, height: `${bereich.h * 100}%` }}
      />
      {createPortal(
        <div ref={menue} className="schwebe andock" style={stil} onPointerDown={onPointerDown}>
          {children}
        </div>,
        document.body
      )}
    </>
  )
}
