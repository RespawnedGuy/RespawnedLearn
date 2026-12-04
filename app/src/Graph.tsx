// Graph unter einem ```graph-Block (Lernen 1.17): eigene SVG-Zeichnung im Stil „Linie“, Kurven in den Stiftfarben.
// Verschieben (ziehen, am Handy waagerecht), Zoomen (Strg+Rad, zwei Finger, Knöpfe) gilt nur für die Ansicht und wird
// nicht gespeichert. Antippen zeigt die Werte an der Stelle. Schieber ändern die Wertzeilen erst beim Loslassen.
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { abtasten, achsenSchritte, liesGraph, liesZahl, mathjsonWert, nullstellen, yBereich, type Graph, type Punkt } from '@rl/kern'
import { kurve, symbolName, type Kurve } from '@rl/oberflaeche'
import { Formel } from './Inhalt'

export const GRAPH_FARBEN = ['var(--stift-alltag)', 'var(--stift-wichtig)', 'var(--stift-ergaenzung)', 'var(--tinte)']
const FLAECHE = 240
const RAND = { links: 44, rechts: 10, oben: 10, unten: 22 }

/** Höhe des ganzen Graphen samt Schiebern, damit der Editor vorher Platz lässt */
export function graphHoehe(g: Graph): number {
  return FLAECHE + 48 + g.werte.length * 44 + Math.min(1, g.kurven.length) * 30
}

interface Rechnung {
  achse: string | null
  kurven: (Kurve | null)[]
  namen: (string | null)[]
}

interface Sicht {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** Kurze deutsche Zahl für Achsen und Anzeige */
export function zahlKurz(n: number): string {
  if (!Number.isFinite(n)) return '–'
  const b = Math.abs(n)
  if (b !== 0 && (b >= 1e6 || b < 1e-3)) return n.toExponential(2).replace('.', ',').replace('e', '·10^').replace('^+', '^')
  return n.toLocaleString('de-DE', { maximumSignificantDigits: 4 })
}

export function GraphAnsicht({ inhalt, onWert, onGroesse }: { inhalt: string; onWert: (name: string, wert: number) => void; onGroesse?: () => void }) {
  const g = useMemo(() => liesGraph(inhalt), [inhalt])
  const [rechnung, setRechnung] = useState<Rechnung | { fehler: string } | null>(null)
  const [lokal, setLokal] = useState<Record<string, number>>({})
  const [sicht, setSicht] = useState<Sicht | null>(null)
  const [tipp, setTipp] = useState<number | null>(null)
  // Startwert klein, damit der Graph den Editor nie breiter macht als den Bildschirm; danach gemessen
  const [breite, setBreite] = useState(280)
  const flaeche = useRef<HTMLDivElement>(null)

  // Kurven und Namen nur neu lesen, wenn sich Formeln oder Namen ändern, nicht bei jedem Wert
  const schluessel = [g.x.name, ...g.kurven.map((k) => k.latex), '|', ...g.werte.map((w) => w.name)].join('\n')
  useEffect(() => {
    let weg = false
    void (async () => {
      const achse = await symbolName(g.x.name)
      const kurven = await Promise.all(g.kurven.map((k) => kurve(k.latex)))
      const namen = await Promise.all(g.werte.map((w) => symbolName(w.name)))
      if (!weg) setRechnung({ achse, kurven, namen })
    })().catch(() => !weg && setRechnung({ fehler: 'Der Rechner lässt sich nicht laden.' }))
    return () => {
      weg = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel])

  // Neuer Bereich im Block → Ansicht zurück; neue Werte → eigene Schieberstände verwerfen
  const bereich = `${g.x.von} ${g.x.bis} ${g.y?.von} ${g.y?.bis}`
  useEffect(() => setSicht(null), [bereich])
  useEffect(() => setLokal({}), [inhalt])
  useEffect(() => onGroesse?.(), [g.werte.length, g.kurven.length, rechnung, onGroesse])

  useEffect(() => {
    const el = flaeche.current
    if (!el) return
    const ro = new ResizeObserver(() => setBreite(Math.max(200, el.clientWidth)))
    ro.observe(el)
    setBreite(Math.max(200, el.clientWidth || 280))
    return () => ro.disconnect()
  }, [])

  const bereit = rechnung && !('fehler' in rechnung) ? rechnung : null
  const werte: Record<string, number> = {}
  if (bereit) g.werte.forEach((w, i) => bereit.namen[i] && (werte[bereit.namen[i]!] = lokal[w.name] ?? w.wert))
  const fehlend = new Map<string, string>()
  const funktionen = (bereit?.kurven ?? []).map((k) => {
    if (!k || !bereit?.achse) return null
    for (const v of k.variablen) if (v.name !== bereit.achse && !(v.name in werte)) fehlend.set(v.name, v.latex)
    return (x: number) => mathjsonWert(k.json, { ...werte, [bereit.achse!]: x })
  })

  const x0 = sicht?.x0 ?? g.x.von
  const x1 = sicht?.x1 ?? g.x.bis
  const n = Math.min(800, Math.max(120, Math.round(breite / 1.5)))
  const stuecke: Punkt[][][] = funktionen.map((f) => (f && !fehlend.size ? abtasten(f, x0, x1, n) : []))
  const [ya, yb] = sicht ? [sicht.y0, sicht.y1] : g.y ? [g.y.von, g.y.bis] : yBereich(stuecke)
  const s: Sicht = { x0, x1, y0: ya, y1: yb }

  const w = breite - RAND.links - RAND.rechts
  const h = FLAECHE - RAND.oben - RAND.unten
  const px = (x: number) => RAND.links + ((x - s.x0) / (s.x1 - s.x0)) * w
  const py = (y: number) => RAND.oben + (1 - (y - s.y0) / (s.y1 - s.y0)) * h
  const xWert = (p: number) => s.x0 + ((p - RAND.links) / w) * (s.x1 - s.x0)
  const begrenze = (v: number) => Math.max(-1e5, Math.min(1e5, v))
  const pfad = (st: Punkt[]) => st.map(([x, y], i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${begrenze(py(y)).toFixed(1)}`).join('')

  const zoome = (faktor: number, mx = (s.x0 + s.x1) / 2, my = (s.y0 + s.y1) / 2) =>
    setSicht({ x0: mx + (s.x0 - mx) * faktor, x1: mx + (s.x1 - mx) * faktor, y0: my + (s.y0 - my) * faktor, y1: my + (s.y1 - my) * faktor })

  // Ziehen, zwei Finger, Antippen
  const zeiger = useRef(new Map<number, { x: number; y: number }>())
  const zug = useRef<{ start: Sicht; x: number; y: number; abstand: number; bewegt: boolean } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const ort = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }
  const abstand = () => {
    const p = [...zeiger.current.values()]
    return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)
  }
  const runter = (e: ReactPointerEvent<SVGSVGElement>) => {
    svg.current?.setPointerCapture(e.pointerId)
    zeiger.current.set(e.pointerId, ort(e))
    const p = ort(e)
    zug.current = { start: s, x: p.x, y: p.y, abstand: abstand(), bewegt: zeiger.current.size > 1 }
  }
  const bewege = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!zeiger.current.has(e.pointerId) || !zug.current) return
    zeiger.current.set(e.pointerId, ort(e))
    const z = zug.current
    const p = ort(e)
    if (zeiger.current.size > 1 && z.abstand > 0) {
      const f = z.abstand / Math.max(1, abstand())
      const st = z.start
      const mx = (st.x0 + st.x1) / 2
      const my = (st.y0 + st.y1) / 2
      setSicht({ x0: mx + (st.x0 - mx) * f, x1: mx + (st.x1 - mx) * f, y0: my + (st.y0 - my) * f, y1: my + (st.y1 - my) * f })
      return
    }
    if (!z.bewegt && Math.hypot(p.x - z.x, p.y - z.y) < 5) return
    z.bewegt = true
    const dx = ((p.x - z.x) / w) * (z.start.x1 - z.start.x0)
    const dy = ((p.y - z.y) / h) * (z.start.y1 - z.start.y0)
    setSicht({ x0: z.start.x0 - dx, x1: z.start.x1 - dx, y0: z.start.y0 + dy, y1: z.start.y1 + dy })
  }
  const hoch = (e: ReactPointerEvent<SVGSVGElement>) => {
    const z = zug.current
    zeiger.current.delete(e.pointerId)
    if (zeiger.current.size === 0) {
      if (z && !z.bewegt) setTipp(xWert(ort(e).x))
      zug.current = null
    } else zug.current = { start: s, ...ort(e), abstand: 0, bewegt: true }
  }
  // Strg+Rad (auch Zwei-Finger-Zoom am Touchpad): ohne Strg scrollt das Rad die Mitschrift weiter
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const rad = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const p = ort(e)
      zoomeRef.current(Math.exp(e.deltaY * 0.002), xWertRef.current(p.x), yWertRef.current(p.y))
    }
    el.addEventListener('wheel', rad, { passive: false })
    return () => el.removeEventListener('wheel', rad)
  }, [])
  const zoomeRef = useRef(zoome)
  zoomeRef.current = zoome
  const xWertRef = useRef(xWert)
  xWertRef.current = xWert
  const yWertRef = useRef((p: number) => s.y0 + (1 - (p - RAND.oben) / h) * (s.y1 - s.y0))
  yWertRef.current = (p: number) => s.y0 + (1 - (p - RAND.oben) / h) * (s.y1 - s.y0)

  const xs = achsenSchritte(s.x0, s.x1, Math.max(3, Math.round(w / 70)))
  const ys = achsenSchritte(s.y0, s.y1, Math.max(3, Math.round(h / 40)))
  const nullen = funktionen.map((f) => (f && !fehlend.size ? nullstellen(f, s.x0, s.x1, 300) : []))
  const meldung = rechnung && 'fehler' in rechnung ? rechnung.fehler : !rechnung ? 'Rechner wird geladen …' : !bereit?.achse ? `Die Achse „${g.x.name}“ ist kein Name.` : bereit.kurven.some((k) => !k) ? 'Eine Kurve lässt sich nicht lesen.' : null

  return (
    <div className="graph" style={{ minHeight: graphHoehe(g) }}>
      {g.kurven.length > 0 && (
        <div className="graph-legende">
          {g.kurven.map((k, i) => (
            <span key={k.zeile} className="graph-legende-eintrag">
              <i style={{ background: GRAPH_FARBEN[i % 4] }} />
              <Formel tex={k.name ? `${k.name} = ${k.latex}` : k.latex} />
            </span>
          ))}
        </div>
      )}
      <div className="graph-flaeche" ref={flaeche}>
        <svg ref={svg} viewBox={`0 0 ${breite} ${FLAECHE}`} style={{ width: '100%', height: FLAECHE }} role="img" aria-label={`Graph über ${g.x.name} von ${zahlKurz(s.x0)} bis ${zahlKurz(s.x1)}`} onPointerDown={runter} onPointerMove={bewege} onPointerUp={hoch} onPointerCancel={hoch}>
          <defs>
            <clipPath id={`graph-clip-${breite}`}>
              <rect x={RAND.links} y={RAND.oben} width={w} height={h} />
            </clipPath>
          </defs>
          <rect className="graph-grund" x={RAND.links} y={RAND.oben} width={w} height={h} />
          {xs.map((x) => (
            <g key={`x${x}`}>
              <line className={x === 0 ? 'graph-achse' : 'graph-gitter'} x1={px(x)} x2={px(x)} y1={RAND.oben} y2={RAND.oben + h} />
              <text className="graph-zahl" x={px(x)} y={FLAECHE - 6} textAnchor="middle">{zahlKurz(x)}</text>
            </g>
          ))}
          {ys.map((y) => (
            <g key={`y${y}`}>
              <line className={y === 0 ? 'graph-achse' : 'graph-gitter'} x1={RAND.links} x2={RAND.links + w} y1={py(y)} y2={py(y)} />
              <text className="graph-zahl" x={RAND.links - 6} y={py(y) + 4} textAnchor="end">{zahlKurz(y)}</text>
            </g>
          ))}
          <g clipPath={`url(#graph-clip-${breite})`}>
            {stuecke.map((st, i) => st.map((teil, j) => <path key={`${i}-${j}`} d={pfad(teil)} className="graph-kurve" style={{ stroke: GRAPH_FARBEN[i % 4] }} />))}
            {nullen.map((liste, i) => liste.map((x) => <circle key={`n${i}-${x}`} cx={px(x)} cy={py(0)} r={3.5} className="graph-null" style={{ stroke: GRAPH_FARBEN[i % 4] }} />))}
            {tipp !== null && tipp >= s.x0 && tipp <= s.x1 && (
              <>
                <line className="graph-tipp" x1={px(tipp)} x2={px(tipp)} y1={RAND.oben} y2={RAND.oben + h} />
                {funktionen.map((f, i) => {
                  const y = f?.(tipp)
                  return f && Number.isFinite(y) ? <circle key={`t${i}`} cx={px(tipp)} cy={py(y!)} r={4} style={{ fill: GRAPH_FARBEN[i % 4] }} /> : null
                })}
              </>
            )}
          </g>
        </svg>
        <div className="graph-zoom">
          <button type="button" aria-label="Vergrößern" onClick={() => zoome(0.5)}>+</button>
          <button type="button" aria-label="Verkleinern" onClick={() => zoome(2)}>−</button>
          {sicht && <button type="button" aria-label="Ansicht zurücksetzen" onClick={() => setSicht(null)}>⟲</button>}
        </div>
      </div>
      <div className="graph-zeile klein-leise" aria-live="polite">
        {meldung ??
          (fehlend.size
            ? [...fehlend].map(([name, latex]) => (
                <button key={name} type="button" className="knopf klein" onClick={() => onWert(latex, 1)}>
                  Wert für <Formel tex={latex} /> fehlt: 1 setzen
                </button>
              ))
            : tipp !== null
              ? [`${g.x.name} = ${zahlKurz(tipp)}`, ...funktionen.map((f, i) => (f ? `${g.kurven[i].name ?? 'y'} = ${zahlKurz(f(tipp))}` : ''))].filter(Boolean).join(' · ')
              : nullen.some((l) => l.length)
                ? `Nullstellen: ${[...new Set(nullen.flat())].sort((a, b) => a - b).slice(0, 6).map(zahlKurz).join('; ')}`
                : 'Antippen zeigt die Werte, ziehen verschiebt.')}
      </div>
      {g.werte.map((wz) => (
        <Schieber key={wz.name} name={wz.name} wert={lokal[wz.name] ?? wz.wert} gespeichert={wz.wert} onLokal={(v) => setLokal((l) => ({ ...l, [wz.name]: v }))} onWert={(v) => onWert(wz.name, v)} />
      ))}
    </div>
  )
}

/** Schieber für eine Wertzeile: Spanne um den gespeicherten Wert, Feld zum genauen Eintippen */
function Schieber({ name, wert, gespeichert, onLokal, onWert }: { name: string; wert: number; gespeichert: number; onLokal: (v: number) => void; onWert: (v: number) => void }) {
  // Die Spanne bleibt, während man zieht; erst ein eingetippter Wert legt sie neu um
  const [mitte, setMitte] = useState(gespeichert)
  const spanne = Math.abs(mitte) || 1
  const [feld, setFeld] = useState<string | null>(null)
  const fertig = () => wert !== gespeichert && onWert(wert)
  return (
    <div className="graph-schieber">
      <span className="graph-schieber-name">
        <Formel tex={name} />
      </span>
      <input
        type="range"
        aria-label={`Schieber für ${name}`}
        min={mitte - spanne}
        max={mitte + spanne}
        step={spanne / 100}
        value={wert}
        onChange={(e) => onLokal(Number(e.target.value))}
        onPointerUp={fertig}
        onKeyUp={fertig}
        onBlur={fertig}
      />
      <input
        className="eingabe graph-schieber-zahl"
        inputMode="decimal"
        aria-label={`${name} genau`}
        value={feld ?? zahlKurz(wert).replace(/\./g, '')}
        onFocus={(e) => {
          setFeld(String(Number(wert.toPrecision(6))).replace('.', ','))
          e.target.select()
        }}
        onChange={(e) => setFeld(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            ;(e.target as HTMLInputElement).blur()
          }
        }}
        onBlur={() => {
          const v = feld === null ? null : liesZahl(feld)
          setFeld(null)
          if (v !== null && v !== gespeichert) {
            setMitte(v)
            onWert(v)
          }
        }}
      />
    </div>
  )
}
