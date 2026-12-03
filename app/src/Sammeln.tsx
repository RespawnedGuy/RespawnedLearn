import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { istTafel, tafeln, lesestand, modulVon, type Bereich, type Eintrag, type Farbe } from '@rl/kern'
import { PdfAnsicht, Werkzeugleiste, ausschnitt, ZurueckPfeil, ersetzeOrt, melde, mitFinger, ortLink, useDaten, type Werkzeug } from '@rl/oberflaeche'
import { naechsteSeite, type Rueckweg } from '@rl/kern'
import { benenneSkript, merkeLesestelle } from './wissen'
import { useLernzeit } from './lernzeitMessen'
import { useScrollHalten } from './scrollHalten'
import { SammelnPlan } from './SammelnPlan'
import { ModulSeite, Start } from './Start'
import { InhaltKnopf } from './Kapitel'
import { Mitschrift } from './Mitschrift'
import { AnsichtKopf, Trenner, useAnordnung } from './Blaetter'
import { BuchAnsicht, markierungInsBuch, type BuchSprung, fotosInsBuch, lineaturVon, neuesBuch, setzeBuchLineatur, benenneNotizbuch } from './Buch'
import { NameFeld } from './NameFeld'
import { BuchWahl } from './BuchWahl'
import { BuchAlleinSeite } from './BuchAllein'
import { hebeAn } from './anheben'
import { RueckwegKnopf, useRueckwege } from './Rueckweg'
import { loeseSeitenverweise } from './loeschen'
import { fuegeEinPerKnopf } from './kopieren'
import { meldeOffeneSeite, umschaltePinListe } from './pinsDaten'
import { useSkriptMarkieren } from './SkriptMarkieren'
import { useAblage } from './ablage'

/** Ab hier stehen Skript und Blätter nebeneinander und scrollen je für sich (wie `@media (max-width: 900px)` in lernen.css) */
const BREIT = '(min-width: 901px)'

function useBreit(): boolean {
  const [breit, setBreit] = useState(() => matchMedia(BREIT).matches)
  useEffect(() => {
    const m = matchMedia(BREIT)
    const f = () => setBreit(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return breit
}

/** Sammeln: Startseite mit Modulen und Büchern. Mit Quelle: das Skript scrollt, Blätter stehen daneben. */
export function Sammeln({ ort }: { ort: string[] }) {
  const { bestand } = useDaten()
  if (ort[1] === 'modul' && ort[2]) return <ModulSeite key={ort[2]} id={ort[2]} />
  if (ort[1] === 'mitschrift' && ort[2]) return <Mitschrift key={ort[2]} id={ort[2]} anker={ort[3]} />
  // `buch/<id>/<seite>/<marke>`: Seite und Markierung sind freiwillig (Sprung aus einem Baustein, Lernen 1.9)
  if (ort[1] === 'buch' && ort[2]) return <BuchAlleinSeite key={ort[2]} id={ort[2]} seite={Number(ort[3]) || 0} marke={ort[4]} />
  const quelle = ort[1] ? bestand.dokumente.get(ort[1]) : undefined
  // Stellen-Verweise tragen nur die ID; ist sie ein Notizbuch, öffnet sich das Buch an der Seite
  if (quelle?.typ === 'notizbuch') return <BuchAlleinSeite key={quelle.id} id={quelle.id} seite={Number(ort[2]) || 0} />
  // Ohne Seite in der Adresse dort weiter, wo zuletzt gelesen wurde (Lesestand aller Geräte), sonst Seite 1
  if (quelle) return <Angehoben key={quelle.id} quelle={quelle} seite={(ort[2] && Number(ort[2])) || lesestand(bestand)[quelle.id]?.seite || 1} />
  return <Start />
}

/** Erst alte Zeichenblätter zu Notizbüchern anheben (Vertrag Lernen 1.3), dann den Übungsplatz zeigen */
function Angehoben({ quelle, seite }: { quelle: Eintrag; seite: number }) {
  const { speicher, bestand } = useDaten()
  const [fertig, setFertig] = useState(false)
  useEffect(() => {
    let weg = false
    void hebeAn(speicher, bestand, quelle)
      .then((n) => n && melde(n === 1 ? 'Die Blätter dieses Skripts stehen jetzt in einem Notizbuch.' : `Die Blätter dieses Skripts stehen jetzt in ${n} Notizbüchern.`))
      .catch(() => melde('Die alten Blätter ließen sich nicht übernehmen. Sie bleiben unverändert im Ordner.'))
      .finally(() => !weg && setFertig(true))
    return () => {
      weg = true
    }
    // nur einmal je Skript; spätere Änderungen sind schon im neuen Format
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return fertig ? <Uebungsplatz quelle={quelle} seite={seite} /> : <div className="leer">Wird geöffnet …</div>
}

function Uebungsplatz({ quelle, seite: sprungSeite }: { quelle: Eintrag; seite: number }) {
  // Knopf „Einfügen“ in der Werkzeugleiste, sobald etwas kopiert ist
  const ablage = useAblage()
  const { speicher, bestand } = useDaten()
  const breit = useBreit()
  // Die Seite in der Adresse ist ein Sprungziel (Lesestand, Inhalt, Link); beim Scrollen folgt `seite` der sichtbaren
  const [seite, setSeite] = useState(sprungSeite)
  const seiteRef = useRef(sprungSeite)
  const [sprung, setSprung] = useState({ seite: sprungSeite, mal: 0, sanft: false })
  const springe = (nr: number) => setSprung((s) => ({ seite: nr, mal: s.mal + 1, sanft: true }))
  const [skriptFlaeche, setSkriptFlaeche] = useState<HTMLElement | null>(null)
  const platz = useRef<HTMLDivElement>(null)
  // Am Handy steht immer nur eine Ansicht da (Nils 13.11.: dort wird kaum mitgeschrieben)
  const [handyWahl, setHandyWahl] = useState<string>('pdf')
  // Am Handy liest man eher (Nils 13.11.): mit „Lesen“ scrollt der Finger das Skript, statt zu schreiben
  const [werkzeug, setWerkzeug] = useState<Werkzeug>(() => (!matchMedia(BREIT).matches && mitFinger() ? 'lesen' : 'stift'))
  const [farbe, setFarbe] = useState<Farbe>('alltag')
  const ansichten = useAnordnung(quelle.id)
  // Breiten während des Ziehens am Trenner, gespeichert erst beim Loslassen
  const [entwurf, setEntwurf] = useState<Record<string, number>>({})
  const [seiten, setSeiten] = useState(0)
  const [vollbild, setVollbild] = useState(false)
  const modul = modulVon(bestand, quelle.id)

  // Skript ausgeblendet (z. B. altes Heft für ein Buch auf Papier): dann keine Seitenzahl, dafür „Skript zeigen“
  const skriptZu = ansichten.anordnung.ansichten.some((v) => v.art === 'pdf' && v.zu)

  // Randmarken: Eine Skriptseite zählt erst, wenn sie 2 s stehen bleibt, damit Durchscrollen keine Marken setzt.
  // Die beim Öffnen angesprungene Seite gilt sofort. Ohne sichtbares Skript entsteht keine Marke.
  const [stabil, setStabil] = useState(sprungSeite)
  useEffect(() => {
    const t = setTimeout(() => setStabil(seite), 2000)
    return () => clearTimeout(t)
  }, [seite])
  const ziel = skriptZu ? null : { anhang: quelle.id, seite: stabil }
  // „Diese Seite anpinnen“ (Lernen 1.15) nimmt die Skriptseite unter der Seitenzahl
  useEffect(() => {
    meldeOffeneSeite(skriptZu ? null : { quelle: quelle.id, seite, titel: quelle.titel })
  }, [skriptZu, quelle.id, quelle.titel, seite])
  useEffect(() => () => meldeOffeneSeite(null), [])
  useLernzeit({ ziel: modul?.id ?? quelle.id, art: 'sammeln', quelle: quelle.id, ...(skriptZu ? {} : { seite: stabil }) })

  // Aktives Buch: offen und in den letzten 15 Minuten beschrieben. Dorthin geht jede neue Markierung als Ausschnitt.
  const aktiv = useRef<{ id: string; nr: number; zeit: number } | null>(null)
  const aktivesBuch = () => {
    const a = aktiv.current
    // Tabs des Tafelwerks bekommen nie von selbst etwas (Lernen 1.13)
    if (!a || Date.now() - a.zeit > 15 * 60_000 || istTafel(bestand.dokumente.get(a.id))) return null
    return ansichten.anordnung.ansichten.some((v) => v.id === a.id && !v.zu) ? a : null
  }
  const markierungAuchInsBuch = async (m: { seite: number; bereich: Bereich; marke: string }) => {
    const a = aktivesBuch()
    if (!a) return
    const src = await ausschnitt(speicher, String(quelle.felder.datei ?? ''), m.seite, m.bereich, 1400)
    if (!src) return
    await markierungInsBuch(speicher, a.id, a.nr, { anhang: quelle.id, ...m }, src)
    melde(`Steht auch in „${bestand.dokumente.get(a.id)?.titel ?? 'Notizbuch'}“.`)
  }
  const markieren = useSkriptMarkieren({
    quelle,
    werkzeug,
    farbe,
    nachNeuerMarke: (m) => void markierungAuchInsBuch(m),
    bausteinTitel: 'Baustein: findet sich in allen Skripten wieder; ist ein Notizbuch aktiv, steht die Stelle auch dort'
  })

  // Rückweg: „✎ n“ auf der Skriptseite öffnet die Stelle im Buch
  const wege = useRueckwege(quelle.id)
  const [buchSprung, setBuchSprung] = useState<(BuchSprung & { id: string }) | null>(null)
  const oeffneStelle = (w: Rueckweg) => {
    ansichten.zeigeBuch(w.buch)
    setHandyWahl(w.buch)
    setBuchSprung((s) => ({ id: w.buch, nr: w.nr, y: w.y, mal: (s?.mal ?? 0) + 1 }))
  }

  // Sprung von außen (Inhalt, Link, Zurück im Verlauf): dorthin scrollen. Die eigene Adresse beim Scrollen ändert
  // `sprungSeite` nur auf die schon sichtbare Seite, das springt nicht.
  useEffect(() => {
    if (sprungSeite === seiteRef.current) return
    seiteRef.current = sprungSeite
    setSeite(sprungSeite)
    springe(sprungSeite)
  }, [sprungSeite])

  const sichtbar = (nr: number) => {
    seiteRef.current = nr
    setSeite(nr)
    ersetzeOrt('sammeln', quelle.id, nr)
  }

  // Stelle merken, damit die Startseite genau hier weitermacht (erst wenn das Scrollen kurz ruht)
  useEffect(() => {
    const t = setTimeout(() => void merkeLesestelle(speicher, quelle.id, seite), 1500)
    return () => clearTimeout(t)
  }, [speicher, quelle.id, seite])

  // Höhe des Platzes bis zum unteren Rand: Skript und Blätter scrollen darin je für sich
  useLayoutEffect(() => {
    const el = platz.current
    if (!el || !breit) return
    const messen = () => el.style.setProperty('--platz-oben', `${Math.max(0, el.getBoundingClientRect().top + scrollY)}px`)
    messen()
    // Vollbild blendet den Kopf erst im nächsten Effekt aus: danach noch einmal messen
    const f = requestAnimationFrame(messen)
    addEventListener('resize', messen)
    return () => {
      cancelAnimationFrame(f)
      removeEventListener('resize', messen)
    }
  }, [breit, vollbild])

  // Pfeile und Bild auf/ab blättern seitenweise, auch im scrollenden Skript
  useEffect(() => {
    const tasten = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || t?.isContentEditable) return
      // ein offener Dialog (z. B. Inhalt) schließt mit Esc selbst
      if (document.querySelector('.dialog-huelle, dialog[open]')) return
      if (e.key === 'Escape' && vollbild) setVollbild(false)
      const r = e.key === 'ArrowLeft' || e.key === 'PageUp' ? -1 : e.key === 'ArrowRight' || e.key === 'PageDown' ? 1 : 0
      if (!r) return
      e.preventDefault()
      springe(naechsteSeite(seiteRef.current, r, seiten))
    }
    addEventListener('keydown', tasten)
    return () => removeEventListener('keydown', tasten)
  }, [vollbild, seiten])

  // Vollbild: Kopf und Leiste weg, das Skript nutzt die ganze Höhe
  useEffect(() => {
    if (!vollbild) return
    const raus = () => !document.fullscreenElement && setVollbild(false)
    document.body.classList.add('vollbild-an')
    document.addEventListener('fullscreenchange', raus)
    return () => {
      document.body.classList.remove('vollbild-an')
      document.removeEventListener('fullscreenchange', raus)
    }
  }, [vollbild])

  const vollbildUmschalten = () => {
    if (vollbild) {
      setVollbild(false)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
      return
    }
    setVollbild(true)
    // Wo der Browser echtes Vollbild kann, verschwinden auch seine Leisten; sonst reicht das Ausblenden des Kopfs
    void document.documentElement.requestFullscreen?.().catch(() => {})
  }

  // Wohin Bilder gehen: ins erste offene Notizbuch; gibt es keins, entsteht eins zu diesem Skript
  const buchFuerBild = async (): Promise<string> => {
    const da = ansichten.zielBuch((id) => istTafel(bestand.dokumente.get(id)))
    if (da) return da
    const id = await neuesBuch(speicher, { titel: `Notizen ${quelle.titel}`, lineatur: 'kariert', modul: modul?.id ?? null })
    ansichten.zeigeBuch(id)
    return id
  }

  // Bild aus der Zwischenablage (Screenshot, Strg+V) aufs erste offene Blatt
  useEffect(() => {
    const einfuegen = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || (e.target as HTMLElement | null)?.isContentEditable) return
      const bilder = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
      if (!bilder.length) return
      e.preventDefault()
      void buchFuerBild().then((id) => fotosInsBuch(speicher, id, bilder))
    }
    addEventListener('paste', einfuegen)
    return () => removeEventListener('paste', einfuegen)
  })

  const skript = (
      <PdfAnsicht
        app="lernen"
        anhangId={quelle.id}
        pfad={String(quelle.felder.datei ?? '')}
        marken={markieren.marken}
        werkzeug={werkzeug}
        farbe={farbe}
        springeZu={sprung}
        onSeite={sichtbar}
        scrollFlaeche={breit ? skriptFlaeche : null}
        onSeiten={setSeiten}
        gewaehlt={markieren.gewaehlt}
        haltZiel={markieren.haltZiel}
        treffen={markieren.treffen}
        onRechteck={markieren.onRechteck}
        zusatz={(nr) => (
          <>
          {wege.get(nr) && <RueckwegKnopf wege={wege.get(nr)!} onOeffne={oeffneStelle} onLoesen={(w) => void loeseSeitenverweise(speicher, w.buch, w.nr, { anhang: quelle.id, seite: nr })} />}
          {markieren.anSeite(nr)}
          </>
        )}
      />
  )
  const alleOffen = ansichten.anordnung.ansichten.filter((v) => !v.zu)
  const offeneBuecher = alleOffen.filter((v) => v.art === 'buch').map((v) => v.id)
  const handy = alleOffen.find((v) => v.id === handyWahl) ?? alleOffen[0]
  const offen = breit ? alleOffen : alleOffen.filter((v) => v === handy)
  const halten = useScrollHalten(offen.map((v) => v.id).join(' '))

  return (
    <div>
      <div className="plan-leiste">
        <h1 className="plan-titel">
          <NameFeld name={quelle.titel} art="Skript" leerErlaubt onName={(n) => void benenneSkript(speicher, bestand, quelle.id, n)} />
        </h1>
        <InhaltKnopf quelle={quelle} seite={seite} />
        {/* Werkzeugleiste in der Zeile (Nils 2026-11-17): oben zwischen Inhaltsverzeichnis und Seitenzahl; links,
            rechts, im Vollbild und am Handy stellt glas.css sie fest an den Rand */}
        <span className="plan-luecke" />
        <Werkzeugleiste
          werkzeug={werkzeug}
          farbe={farbe}
          onWerkzeug={setWerkzeug}
          onFarbe={setFarbe}
          onBilder={(d) => void buchFuerBild().then((id) => fotosInsBuch(speicher, id, d))}
          onEinfuegen={ablage && offeneBuecher.length ? () => void fuegeEinPerKnopf(speicher, offeneBuecher, ablage) : undefined}
          onPins={umschaltePinListe}
        />
        <span className="plan-luecke" />
        {skriptZu ? (
          <button type="button" className="knopf klein" onClick={() => ansichten.oeffne('pdf')}>
            Skript zeigen
          </button>
        ) : (
          <span className="klein-leise" aria-live="polite">
            S. {seite}
            {seiten ? ` / ${seiten}` : ''}
          </span>
        )}
        {modul && !skriptZu && <SammelnPlan modul={modul} quelle={quelle} seite={stabil} />}
        <BuchWahl quelle={quelle} modul={modul?.id ?? null} offen={alleOffen.filter((v) => v.art === 'buch').map((v) => v.id)} onWahl={ansichten.zeigeBuch} />
        <button type="button" className="knopf klein" onClick={vollbildUmschalten} title="Kopf ausblenden, ganze Seite zeigen">
          ⤢ Vollbild
        </button>
      </div>
      {!breit && alleOffen.length > 1 && (
        <div className="segmente klein handy-ansichten" role="tablist" aria-label="Ansicht">
          {alleOffen.map((v) => (
            <button key={v.id} type="button" role="tab" aria-selected={v === handy} className={v === handy ? 'aktiv' : ''} onClick={() => {
                setHandyWahl(v.id)
                setBuchSprung(null)
                // zurück zum Skript: dort weiter, wo es zuletzt stand
                if (v.art === 'pdf') setSprung((s) => ({ seite: seiteRef.current, mal: s.mal + 1, sanft: false }))
                else scrollTo({ top: 0 })
              }}>
              {v.art === 'pdf' ? 'Skript' : (bestand.dokumente.get(v.id)?.titel ?? 'Buch')}
            </button>
          ))}
        </div>
      )}
      <div ref={platz} className="uebungsplatz">
        {offen.map((v, i) => (
          <Fragment key={v.id}>
            {i > 0 && (
              <Trenner
                links={{ ...offen[i - 1], breite: entwurf[offen[i - 1].id] ?? offen[i - 1].breite }}
                rechts={{ ...v, breite: entwurf[v.id] ?? v.breite }}
                onZiehen={setEntwurf}
                onFertig={(b) => {
                  ansichten.breiten(b)
                  setEntwurf({})
                }}
              />
            )}
            <section
              ref={(el) => {
                halten.anmelden(v.id, el)
                if (v.art === 'pdf') setSkriptFlaeche(el)
              }}
              onScroll={halten.merken(v.id)}
              className={`platz-ansicht ${v.art === 'pdf' ? 'platz-skript' : 'platz-blatt'}`}
              style={{ flexGrow: entwurf[v.id] ?? v.breite } as CSSProperties}
              aria-label={v.art === 'pdf' ? 'Skript' : (bestand.dokumente.get(v.id)?.titel ?? 'Notizbuch')}
            >
              <AnsichtKopf
                ansicht={v}
                name={
                  v.art === 'pdf' ? (
                    'Skript'
                  ) : (
                    <NameFeld name={bestand.dokumente.get(v.id)?.titel ?? 'Notizbuch'} art={istTafel(bestand.dokumente.get(v.id)) ? 'Tab' : 'Notizbuch'} onName={(n) => void benenneNotizbuch(speicher, v.id, n)} />
                  )
                }
                lineatur={v.art === 'buch' ? lineaturVon(bestand.dokumente.get(v.id)) : undefined}
                erste={i === 0}
                letzte={i === offen.length - 1}
                allein={alleOffen.length === 1}
                onLineatur={(l) => void setzeBuchLineatur(speicher, v.id, l)}
                onVerschiebe={(r) => ansichten.verschiebe(v.id, r)}
                onSchliesse={() => ansichten.schliesse(v.id)}
              />
              {v.art === 'buch' && istTafel(bestand.dokumente.get(v.id)) && <TafelTabs aktiv={v.id} offen={alleOffen.map((x) => x.id)} onWahl={(neu) => ansichten.tausche(v.id, neu)} />}
              {v.art === 'pdf' ? skript : v.art === 'buch' ? <BuchAnsicht id={v.id} werkzeug={werkzeug} farbe={farbe} ziel={ziel} sprung={buchSprung?.id === v.id ? buchSprung : null} onGeschrieben={(nr) => (aktiv.current = { id: v.id, nr, zeit: Date.now() })} /> : null}
            </section>
          </Fragment>
        ))}
      </div>
      {vollbild && (
        <ZurueckPfeil
          schwebend
          oben={modul && modul.quellen.length > 1 ? ortLink('sammeln', 'modul', modul.id) : ortLink('sammeln')}
          vorher={() => {
            setVollbild(false)
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
          }}
        />
      )}
      {vollbild && (
        <div className="vollbild-steuer" role="toolbar" aria-label="Vollbild">
          <InhaltKnopf quelle={quelle} seite={seite} kompakt />
          <span>
            S. {seite}
            {seiten ? ` / ${seiten}` : ''}
          </span>
          <button type="button" onClick={vollbildUmschalten} title="Vollbild beenden (Esc)" aria-label="Vollbild beenden">
            ✕
          </button>
        </div>
      )}
      {markieren.fenster}
    </div>
  )
}

/** Tabs des Tafelwerks im Kopf einer Spalte: antippen zeigt einen anderen Tab im selben Platz (Lernen 1.13) */
function TafelTabs({ aktiv, offen, onWahl }: { aktiv: string; offen: string[]; onWahl: (id: string) => void }) {
  const { bestand } = useDaten()
  const tabs = tafeln(bestand.dokumente.values()).filter((t) => t.id === aktiv || !offen.includes(t.id))
  if (tabs.length < 2) return null
  return (
    <div className="tafel-tabs tafel-tabs-spalte" role="tablist" aria-label="Tabs des Tafelwerks">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === aktiv} className={`chip${t.id === aktiv ? ' aktiv' : ''}`} onClick={() => t.id !== aktiv && onWahl(t.id)}>
          {t.titel}
        </button>
      ))}
    </div>
  )
}
