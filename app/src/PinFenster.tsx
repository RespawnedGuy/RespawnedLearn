// Fenster einer angepinnten Seite (Lernen 1.15, Nils 2026-11-30): zeigt Skript oder Notizbuch ab der Seite, scrollt
// über die Folgeseiten, markiert wie im Skript (gleiches Menü: Baustein, Lernkarte, Kopieren), schreibt aber nie.
// Am PC schwebt es, lässt sich verschieben und in der Größe ändern und lässt die Ansicht dahinter bedienbar, damit man
// daneben rechnet. Am Handy ist es ein Blatt von unten; nach unten ziehen schließt.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { istTafel, tafeln, type Eintrag, type Farbe, type Pin } from '@rl/kern'
import { MARKIER_ARTEN, PdfAnsicht, Symbol, geheZu, useDaten, useMarkierArt, type Werkzeug } from '@rl/oberflaeche'
import { BuchAnsicht } from './Buch'
import { useSkriptMarkieren } from './SkriptMarkieren'
import { schliessePin, usePinStand } from './pinsDaten'

const SCHMAL = '(max-width: 720px)'
const LAGE = 'rl-pinfenster'
const FARBE: Farbe = 'alltag'

interface Lage {
  x: number
  y: number
  b: number
  h: number
}

/** Lage am PC je Gerät (localStorage), immer ganz im Fenster */
function liesLage(): Lage {
  const b0 = Math.min(560, Math.max(320, Math.round(innerWidth * 0.38)))
  const std = { x: innerWidth - b0 - 24, y: 88, b: b0, h: Math.round(innerHeight * 0.75) }
  let l = std
  try {
    const roh = JSON.parse(localStorage.getItem(LAGE) ?? 'null') as Partial<Lage> | null
    if (roh && [roh.x, roh.y, roh.b, roh.h].every((v) => typeof v === 'number' && Number.isFinite(v))) l = roh as Lage
  } catch {
    /* ohne gemerkte Lage */
  }
  return klemme(l)
}

function klemme(l: Lage): Lage {
  const b = Math.min(Math.max(280, l.b), innerWidth - 16)
  const h = Math.min(Math.max(240, l.h), innerHeight - 16)
  return { b, h, x: Math.min(Math.max(8, l.x), innerWidth - b - 8), y: Math.min(Math.max(8, l.y), innerHeight - h - 8) }
}

function merkeLage(l: Lage) {
  try {
    localStorage.setItem(LAGE, JSON.stringify(l))
  } catch {
    /* dann eben nicht */
  }
}

export function PinFensterOrt() {
  const { fenster } = usePinStand()
  const { bestand } = useDaten()
  if (!fenster) return null
  const quelle = bestand.dokumente.get(fenster.quelle)
  return <PinFenster key={fenster.id} pin={fenster} quelle={quelle} />
}

function PinFenster({ pin, quelle }: { pin: Pin; quelle: Eintrag | undefined }) {
  const ref = useRef<HTMLElement>(null)
  const titel = useRef<HTMLHeadingElement>(null)
  const [flaeche, setFlaeche] = useState<HTMLDivElement | null>(null)
  const [werkzeug, setWerkzeug] = useState<Werkzeug>('lesen')
  // Art des Markierens wie in der Werkzeugleiste gewählt (Nils 2026-12-04), hier nur angezeigt
  const markierArt = useMarkierArt()
  const art = MARKIER_ARTEN.find((a) => a.art === markierArt) ?? MARKIER_ARTEN[0]
  const [seite, setSeite] = useState(pin.seite)
  const [lage, setLage] = useState<Lage>(liesLage)
  const [schmal, setSchmal] = useState(() => matchMedia(SCHMAL).matches)
  const [zug, setZug] = useState(0)
  const buch = quelle?.typ === 'notizbuch'
  // Angepinntes Tafelwerk (Lernen 1.16): die Tabs stehen im Fenster zum Wechseln, so ist das ganze Tafelwerk zur Hand
  const { bestand } = useDaten()
  const tafel = istTafel(quelle)
  const tabs = tafel ? tafeln(bestand.dokumente.values()) : []
  const [tab, setTab] = useState(pin.quelle)
  const zeigeTab = (id: string) => {
    if (id === tab) return
    setTab(id)
    setSeite(id === pin.quelle ? pin.seite : 1)
  }

  useEffect(() => {
    const m = matchMedia(SCHMAL)
    const f = () => setSchmal(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])

  // Fokus hinein, beim Schließen zurück, wo er war
  useEffect(() => {
    const vorher = document.activeElement as HTMLElement | null
    titel.current?.focus({ preventScroll: true })
    return () => vorher?.focus?.({ preventScroll: true })
  }, [])

  // Größe am Griff (CSS resize) merken
  useEffect(() => {
    const el = ref.current
    if (!el || schmal) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      setLage((l) => {
        if (Math.abs(r.width - l.b) < 1 && Math.abs(r.height - l.h) < 1) return l
        const neu = { ...l, b: Math.round(r.width), h: Math.round(r.height) }
        merkeLage(neu)
        return neu
      })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [schmal])

  useEffect(() => {
    const neu = () => setLage((l) => klemme(l))
    addEventListener('resize', neu)
    return () => removeEventListener('resize', neu)
  }, [])

  // Kopf ziehen: am PC verschieben, am Handy nach unten ziehen zum Schließen
  const ziehen = useRef<{ id: number; x: number; y: number; l: Lage } | null>(null)
  const runter = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return
    ziehen.current = { id: e.pointerId, x: e.clientX, y: e.clientY, l: lage }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const bewegen = (e: React.PointerEvent) => {
    const z = ziehen.current
    if (!z || z.id !== e.pointerId) return
    if (schmal) setZug(Math.max(0, e.clientY - z.y))
    else setLage(klemme({ ...z.l, x: z.l.x + e.clientX - z.x, y: z.l.y + e.clientY - z.y }))
  }
  const hoch = (e: React.PointerEvent) => {
    const z = ziehen.current
    if (!z || z.id !== e.pointerId) return
    ziehen.current = null
    if (schmal) {
      if (e.clientY - z.y > 100) schliessePin()
      setZug(0)
    } else merkeLage(lage)
  }

  const tasten = (e: React.KeyboardEvent) => {
    const t = e.target as HTMLElement
    const tippt = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t.isContentEditable
    if (e.key === 'Escape' && !tippt) {
      e.stopPropagation()
      schliessePin()
    }
    // Pfeile und Bild auf/ab gehören hier dem Fenster, nicht dem Skript dahinter
    if (/^(Arrow|Page)/.test(e.key)) e.stopPropagation()
  }

  const gross = () => {
    schliessePin()
    if (tafel) geheZu('nutzen', 'tafelwerk', tab, seite)
    else if (buch) geheZu('sammeln', 'buch', pin.quelle, seite)
    else geheZu('sammeln', pin.quelle, seite)
  }

  const stil: CSSProperties = schmal ? { transform: zug ? `translateY(${zug}px)` : undefined } : { left: lage.x, top: lage.y, width: lage.b, height: lage.h }

  return (
    <section ref={ref} className="pin-fenster" style={stil} role="dialog" aria-modal="false" aria-labelledby="pin-fenster-titel" onKeyDown={tasten}>
      <div className="pin-fenster-kopf" onPointerDown={runter} onPointerMove={bewegen} onPointerUp={hoch} onPointerCancel={hoch}>
        <span className="pin-griff nur-schmal" aria-hidden="true" />
        <Symbol name="pin" groesse={18} />
        <h2 id="pin-fenster-titel" ref={titel} tabIndex={-1} className="pin-fenster-titel">
          {pin.name}
        </h2>
        <span className="klein-leise pin-fenster-seite" aria-live="polite">
          S. {seite}
        </span>
        <div className="segmente klein pin-werkzeuge" role="group" aria-label="Werkzeug">
          {(['lesen', 'markieren'] as const).map((w) => (
            <button
              key={w}
              type="button"
              className={werkzeug === w ? 'aktiv' : ''}
              aria-pressed={werkzeug === w}
              aria-label={w === 'lesen' ? 'Lesen' : art.titel}
              title={w === 'lesen' ? 'Lesen: scrollen' : `${art.titel}: ${art.hinweis} (die Art wählt die Werkzeugleiste)`}
              onClick={() => setWerkzeug(w)}
            >
              <Symbol name={w === 'lesen' ? w : art.symbol} groesse={18} />
            </button>
          ))}
        </div>
        <button type="button" className="knopf klein" onClick={gross} disabled={!quelle} title={tafel ? 'Das Tafelwerk an dieser Seite öffnen' : buch ? 'Das Notizbuch an dieser Seite öffnen' : 'Das Skript an dieser Seite öffnen'}>
          <Symbol name="sammeln" groesse={16} />
          <span className="nur-breit">{tafel ? 'Im Tafelwerk öffnen' : buch ? 'Als Buch öffnen' : 'Im Skript öffnen'}</span>
          <span className="nur-schmal">Öffnen</span>
        </button>
        <button type="button" className="knopf symbol-knopf still" aria-label="Schließen" title="Schließen (Esc)" onClick={schliessePin}>
          <Symbol name="zu" groesse={18} />
        </button>
      </div>
      {tabs.length > 1 && (
        <div className="tafel-tabs pin-tafel-tabs" role="tablist" aria-label="Tabs des Tafelwerks">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={t.id === tab} className={`chip${t.id === tab ? ' aktiv' : ''}`} onClick={() => zeigeTab(t.id)}>
              {t.titel}
            </button>
          ))}
        </div>
      )}
      <div className="pin-fenster-inhalt" ref={setFlaeche}>
        {!quelle ? (
          <div className="leer">Das Skript oder Notizbuch liegt (noch) nicht im Datenordner. Bringt das Sync-Programm es gerade, erscheint es gleich.</div>
        ) : buch ? (
          <BuchImFenster key={tab} id={tab} seite={tab === pin.quelle ? pin.seite : 1} werkzeug={werkzeug} flaeche={flaeche} onSeite={setSeite} />
        ) : (
          flaeche && <SkriptImFenster quelle={quelle} seite={pin.seite} werkzeug={werkzeug} flaeche={flaeche} onSeite={setSeite} />
        )}
      </div>
    </section>
  )
}

function SkriptImFenster({ quelle, seite, werkzeug, flaeche, onSeite }: { quelle: Eintrag; seite: number; werkzeug: Werkzeug; flaeche: HTMLElement; onSeite: (nr: number) => void }) {
  const markieren = useSkriptMarkieren({ quelle, werkzeug, farbe: FARBE })
  const [sprung] = useState({ seite, mal: 1 })
  return (
    <>
      <PdfAnsicht
        app="lernen"
        anhangId={quelle.id}
        pfad={String(quelle.felder.datei ?? '')}
        marken={markieren.marken}
        werkzeug={werkzeug}
        farbe={FARBE}
        nurLesen
        springeZu={sprung}
        onSeite={onSeite}
        scrollFlaeche={flaeche}
        gewaehlt={markieren.gewaehlt}
        haltZiel={markieren.haltZiel}
        treffen={markieren.treffen}
        onRechteck={markieren.onRechteck}
        zusatz={markieren.anSeite}
      />
      {markieren.fenster}
    </>
  )
}

function BuchImFenster({ id, seite, werkzeug, flaeche, onSeite }: { id: string; seite: number; werkzeug: Werkzeug; flaeche: HTMLElement | null; onSeite: (nr: number) => void }) {
  // Einmal an die angepinnte Seite scrollen, sobald sie da ist; danach meldet das Scrollen die oberste sichtbare Seite
  const gesprungen = useRef(false)
  useLayoutEffect(() => {
    if (!flaeche || gesprungen.current) return
    const el = flaeche.querySelector<HTMLElement>(`[data-buchseite="${seite}"]`)
    if (!el) return
    gesprungen.current = true
    flaeche.scrollTop += el.getBoundingClientRect().top - flaeche.getBoundingClientRect().top
  })
  useEffect(() => {
    if (!flaeche) return
    const melden = () => {
      const oben = flaeche.getBoundingClientRect().top + 40
      let nr = seite
      for (const el of flaeche.querySelectorAll<HTMLElement>('[data-buchseite]')) if (el.getBoundingClientRect().top <= oben) nr = Number(el.dataset.buchseite)
      onSeite(nr)
    }
    flaeche.addEventListener('scroll', melden, { passive: true })
    return () => flaeche.removeEventListener('scroll', melden)
  }, [flaeche, seite, onSeite])
  return <BuchAnsicht id={id} werkzeug={werkzeug} farbe={FARBE} nurLesen />
}
