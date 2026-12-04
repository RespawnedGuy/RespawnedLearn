// Notizbuch (Vertrag Lernen 1.3, 5.3): Seiten untereinander, die letzte leere kommt von selbst dazu. Jede Seite hat
// Lineatur, Bilder, Tinte und am Rand die Verweise aufs Skript („S. 12“, Tippen springt hin).
import { useEffect, useRef, useState } from 'react'
import {
  A4,
  blattFormat,
  benenneBuch,
  buchDokument,
  buchSeiteJson,
  buchSeitenNummern,
  linkZiel,
  liesTinte,
  liesBuchSeite,
  liesMarken,
  markeAn,
  ausSeitenbreiten,
  inSeitenbreiten,
  bildAn,
  istTafel,
  kopieVonAusschnitt,
  sichtbareMarken,
  pfade,
  platzFuerMarkierung,
  platzImBuch,
  setzeFeld,
  strichLage,
  ulid,
  verweiseBeimSchreiben,
  SEITE_BREITE,
  type BlattBild,
  type Bereich,
  type BuchBild,
  type BuchSeite,
  type BuchText,
  type Eintrag,
  type Farbe,
  type Lineatur,
  type Strich,
  type Ziel
} from '@rl/kern'
import { TintenEbene, markierArt, melde, neuerAnhang, useDaten, type Speicher, type Treffer, type Werkzeug } from '@rl/oberflaeche'
import { BildAufBlatt, LineaturBild } from './Blaetter'
import { MarkeKnopf } from './MarkeKnopf'
import { SeitenBlase } from './SeitenBlase'
import { BuchMarken, kopiereBuchStelle, type BuchAuswahl } from './BuchMarken'
import { type Uebernahme } from './MarkeRahmen'
import { loescheMarkierungMitMeldung, nimmVonDerSeiteMitMeldung, type AufDerSeite, loeseSeitenverweise } from './loeschen'
import { useEntfLoescht } from './entf'
import { SymbolKnopf } from './BausteinMenue'
import { ausAblage, letzterOrt, merkeOrt, useAblage } from './ablage'
import { fuegeEinMitMeldung, kopiere, useEinfuegeTaste, useKopierTaste, verhaeltnisVon } from './kopieren'
import { TextAufBlatt, neuesTextfeld, nimmTextMitMeldung, setzeText, textAn } from './BuchText'
import { PlatzZiehen, fuegePlatzEinMitMeldung } from './BuchPlatz'

export const LINEATUR_STANDARD: Lineatur = 'kariert'

export const lineaturVon = (e: Eintrag | undefined): Lineatur => (typeof e?.felder.lineatur === 'string' ? (e.felder.lineatur as Lineatur) : LINEATUR_STANDARD)

/** Alle Notizbücher, die nicht archiviert sind; Tabs des Tafelwerks zählen nicht dazu (Lernen 1.13) */
export function notizbuecher(dokumente: Iterable<Eintrag>): Eintrag[] {
  return [...dokumente].filter((e) => e.typ === 'notizbuch' && e.felder.status !== 'archiviert' && !istTafel(e))
}

export const modulVonBuch = (e: Eintrag) => linkZiel(e.felder.modul)

/** Seiten, die es gibt, und die eine leere danach */
export function seitenVon(speicher: Speicher, id: string): number[] {
  const da = buchSeitenNummern(speicher.pfade(), id)
  return [...da, (da[da.length - 1] ?? 0) + 1]
}

export const seitenText = (n: number) => (n === 0 ? 'noch leer' : n === 1 ? '1 Seite' : `${n} Seiten`)

/** Neues Notizbuch anlegen; gehört zum Modul, wenn eins angegeben ist */
export async function neuesBuch(speicher: Speicher, b: { titel: string; lineatur: Lineatur; modul?: string | null }): Promise<string> {
  const id = ulid()
  const jetzt = new Date().toISOString()
  await speicher.schreibe(pfade.buch(id), buchDokument({ id, titel: b.titel, lineatur: b.lineatur, modul: b.modul, erstellt: jetzt }))
  return id
}

export async function setzeBuchLineatur(speicher: Speicher, id: string, lineatur: Lineatur) {
  await speicher.aendere(pfade.buch(id), (t) => setzeFeld(setzeFeld(t, 'lineatur', lineatur), 'geaendert', new Date().toISOString()))
}

/** Notizbuch umbenennen: nur `titel`, ein leerer Name ändert nichts (Vertrag 5.3) */
export async function benenneNotizbuch(speicher: Speicher, id: string, titel: string) {
  await speicher.aendere(pfade.buch(id), (t) => benenneBuch(t, titel, new Date().toISOString()))
}

const aendereSeite = (speicher: Speicher, id: string, nr: number, f: (s: BuchSeite) => BuchSeite) =>
  speicher.aendere(pfade.buchSeite(id, nr), (alt) => buchSeiteJson(f(liesBuchSeite(alt))))

/**
 * Bild ins Buch: unter das unterste Bild der letzten Seite; passt es dort nicht mehr auf die Seite, auf eine neue.
 * Gespeichert wird nur der Verweis auf Foto bzw. PDF-Ausschnitt.
 */
export async function bildInsBuch(speicher: Speicher, id: string, bild: Pick<BuchBild, 'anhang' | 'seite' | 'bereich'>, src: string): Promise<void> {
  const verhaeltnis = await verhaeltnisVon(src)
  const da = buchSeitenNummern(speicher.pfade(), id)
  let nr = da[da.length - 1] ?? 1
  let format = blattFormat(speicher.text(pfade.buchTinte(id, nr)))
  let platz = platzImBuch(liesBuchSeite(speicher.text(pfade.buchSeite(id, nr))).bilder, verhaeltnis, format)
  if (platz.format > format) {
    nr += 1
    format = A4
    platz = platzImBuch([], verhaeltnis, format)
  }
  const { format: _f, ...lage } = platz
  await aendereSeite(speicher, id, nr, (s) => ({ ...s, bilder: [...s.bilder, { id: ulid().slice(-8).toLowerCase(), ...bild, ...lage }] }))
  melde('Bild liegt im Buch. Mit „Markieren“ antippen, dann verschieben, vergrößern oder entfernen.')
}

/**
 * Markierung ins Buch (Vertrag Lernen 1.3, 5.3): der Ausschnitt unter die letzte Zeile der Seite, auf der zuletzt
 * geschrieben wurde, dazu ein Verweis ✦ mit der Markierung und der ID des Ausschnitts (`bild`, Lernen 1.5). Passt er dort nicht mehr hin, oben auf die nächste Seite.
 */
export async function markierungInsBuch(
  speicher: Speicher,
  id: string,
  nr: number,
  m: { anhang: string; seite: number; bereich: Bereich; marke: string },
  src: string
): Promise<void> {
  const verhaeltnis = await verhaeltnisVon(src)
  const lage = (n: number) =>
    platzFuerMarkierung(
      liesBuchSeite(speicher.text(pfade.buchSeite(id, n))).bilder,
      liesTinte(speicher.text(pfade.buchTinte(id, n)) ?? '').map(strichLage),
      m.bereich.b,
      verhaeltnis,
      blattFormat(speicher.text(pfade.buchTinte(id, n)))
    )
  let platz = lage(nr)
  if (!platz) {
    nr += 1
    platz = lage(nr) ?? platzFuerMarkierung([], [], m.bereich.b, verhaeltnis, A4)!
  }
  const p = platz
  const kurz = () => ulid().slice(-8).toLowerCase()
  const bild = kurz()
  await aendereSeite(speicher, id, nr, (s) => ({
    ...s,
    bilder: [...s.bilder, { id: bild, anhang: m.anhang, seite: m.seite, bereich: m.bereich, ...p }],
    verweise: [...s.verweise, { id: kurz(), y: p.y, anhang: m.anhang, seite: m.seite, marke: m.marke, bild, am: new Date().toISOString() }]
  }))
}

export async function fotosInsBuch(speicher: Speicher, id: string, dateien: Iterable<File>) {
  for (const f of dateien) {
    if (!f.type.startsWith('image/')) continue
    const anhang = await neuerAnhang(speicher, f.name ? f : new File([f], `Bild ${new Date().toLocaleString('de-DE')}.png`, { type: f.type }))
    const url = URL.createObjectURL(f)
    try {
      await bildInsBuch(speicher, id, { anhang }, url)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

/** Sprung an eine Stelle im Buch (vom Skript aus, „✎ 2“) */
export interface BuchSprung {
  nr: number
  y: number
  mal: number
}

/** Bis zum nächsten scrollbaren Vorfahren (Ansicht am PC) oder im Fenster (Handy) zu einer Höhe der Seite scrollen */
function scrolleZu(el: HTMLElement, anteil: number) {
  const r = el.getBoundingClientRect()
  let p = el.parentElement
  while (p && !(/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight)) p = p.parentElement
  const ziel = r.top + r.height * anteil
  if (p) p.scrollBy({ top: ziel - p.getBoundingClientRect().top - 80, behavior: 'smooth' })
  else scrollBy({ top: ziel - 160, behavior: 'smooth' })
}

/**
 * Ein Notizbuch: alle Seiten untereinander. Mit `ziel` (die Skriptseite, die gerade offen ist) entstehen beim
 * Schreiben Randmarken (kern/randmarken.ts); ohne Skript keine.
 */
export function BuchAnsicht({
  id,
  werkzeug,
  farbe,
  ziel = null,
  sprung,
  onGeschrieben,
  nurLesen
}: {
  id: string
  werkzeug: Werkzeug
  farbe: Farbe
  ziel?: Ziel | null
  sprung?: BuchSprung | null
  /** nach jedem Strich, mit der Buchseite (macht das Buch zum aktiven für Markierungen) */
  onGeschrieben?: (nr: number) => void
  /** Fenster einer angepinnten Seite (Lernen 1.15): lesen und markieren, nichts schreiben, kein Menü an leeren Stellen */
  nurLesen?: boolean
}) {
  const { speicher, bestand } = useDaten()
  const ref = useRef<HTMLDivElement>(null)
  const [hervor, setHervor] = useState<{ nr: number; y: number } | null>(null)
  useEffect(() => {
    if (!sprung) return
    const el = ref.current?.querySelector<HTMLElement>(`[data-buchseite="${sprung.nr}"]`)
    if (!el) return
    const format = blattFormat(speicher.text(pfade.buchTinte(id, sprung.nr)))
    scrolleZu(el, sprung.y / (SEITE_BREITE * format))
    setHervor({ nr: sprung.nr, y: sprung.y })
    const t = setTimeout(() => setHervor(null), 2500)
    return () => clearTimeout(t)
    // nur bei einem neuen Sprung
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sprung?.mal])
  // Strg+V legt die eigene Kopie an die zuletzt angetippte Stelle dieses Buchs (Lernen 1.12)
  useEinfuegeTaste(() => {
    const k = ausAblage()
    const o = letzterOrt()
    if (!k || o?.buch !== id) return false
    void fuegeEinMitMeldung(speicher, id, o.nr, k, o)
    return true
  })
  const buch = bestand.dokumente.get(id)
  if (!buch) return <div className="leer">Dieses Notizbuch liegt (noch) nicht im Datenordner. Bringt Syncthing es gerade, erscheint es gleich.</div>
  const lineatur = lineaturVon(buch)
  return (
    <div className="buch-seiten" ref={ref}>
      {seitenVon(speicher, id).map((nr) => (
        <BuchBlatt key={nr} id={id} nr={nr} lineatur={lineatur} werkzeug={werkzeug} farbe={farbe} ziel={ziel} hervor={hervor?.nr === nr ? hervor.y : null} onGeschrieben={onGeschrieben} nurLesen={nurLesen} />
      ))}
    </div>
  )
}

/** Nach einem Strich: Randmarke setzen oder verwaiste wegräumen. Gespeichert wird mit der Tinte (1 s Ruhe). */
function markeNachStrich(speicher: Speicher, id: string, nr: number, neu: Strich, alle: Strich[], ziel: Ziel | null) {
  const anfang = neu.punkte[0]?.[1] ?? 0
  const lagen = alle.map(strichLage)
  const marke = { id: ulid().slice(-8).toLowerCase(), am: new Date().toISOString() }
  const pfad = pfade.buchSeite(id, nr)
  // Ändert sich nichts, entsteht auch keine (leere) Seitendatei
  if (!verweiseBeimSchreiben(liesBuchSeite(speicher.text(pfad)).verweise, lagen, anfang, ziel, marke)) return
  void aendereSeite(speicher, id, nr, (s) => {
    const v = verweiseBeimSchreiben(s.verweise, lagen, anfang, ziel, marke)
    return v ? { ...s, verweise: v } : s
  })
}

function BuchBlatt({
  id,
  nr,
  lineatur,
  werkzeug,
  farbe,
  ziel,
  hervor,
  onGeschrieben,
  nurLesen
}: {
  id: string
  nr: number
  lineatur: Lineatur
  werkzeug: Werkzeug
  farbe: Farbe
  ziel: Ziel | null
  hervor: number | null
  onGeschrieben?: (nr: number) => void
  nurLesen?: boolean
}) {
  const { speicher, bestand } = useDaten()
  // Bilder und Markierungen wählt man mit dem Werkzeug Markieren (Nils 2026-11-15), gleich wie im Skript
  const [gewaehlt, setGewaehlt] = useState<string | null>(null)
  // Markieren wie im Skript (Vertrag Lernen 1.9): Rechteck → Baustein
  const [auswahl, setAuswahl] = useState<BuchAuswahl | null>(null)
  // in der Tinte 0,4 s gehalten: Rahmen oder Bild übernimmt den Zeiger; was gleich gelöscht wird
  const [uebernahme, setUebernahme] = useState<Uebernahme | null>(null)
  const [haltZiel, setHaltZiel] = useState<string | null>(null)
  // auf eine leere Stelle getippt, während etwas in der Ablage liegt: dort einfügen (Lernen 1.12)
  const kopie = useAblage()
  // auf eine leere Stelle getippt (Markieren): kleines Menü mit Einfügen, Textfeld, Platz (Lernen 1.12, 1.14)
  const [einfuegen, setEinfuegen] = useState<{ punkt: { x: number; y: number }; x: number; y: number } | null>(null)
  // Textfelder (Lernen 1.14): gewählt, in Bearbeitung, gerade angelegt; gemessene Höhen für Treffer
  const [textWahl, setTextWahl] = useState<string | null>(null)
  const [bearbeite, setBearbeite] = useState<string | null>(null)
  const [neuerText, setNeuerText] = useState<BuchText | null>(null)
  const textHoehen = useRef(new Map<string, number>())
  // Platz einfügen: ab welcher Höhe gezogen wird
  const [platzAb, setPlatzAb] = useState<number | null>(null)
  const buch = bestand.dokumente.get(id)
  const tinte = pfade.buchTinte(id, nr)
  const format = blattFormat(speicher.text(tinte))
  const seite = liesBuchSeite(speicher.text(pfade.buchSeite(id, nr)))
  const markieren = werkzeug === 'markieren'
  // Bearbeiten gehört zum Werkzeug Markieren: Wer wechselt, schließt Rahmen, Menü und Bildwahl
  useEffect(() => {
    if (markieren) return
    setGewaehlt(null)
    setAuswahl(null)
    setEinfuegen(null)
    setTextWahl(null)
    setPlatzAb(null)
  }, [markieren])
  const hoehe = SEITE_BREITE * format
  const aendere = (f: (b: BuchBild[]) => BuchBild[]) => void aendereSeite(speicher, id, nr, (s) => ({ ...s, bilder: f(s.bilder) }))
  const ohneBlatt = ({ blatt: _b, ...b }: BlattBild): BuchBild => b
  const marken = () => sichtbareMarken(liesMarken(bestand.texte.get(pfade.marken('lernen', id)) ?? '')).filter((m) => m.seite === nr)
  /** Ein Bild, das Ausschnitt einer ✦-Marke ist, geht mit seiner Marke (wie „Marke entfernen“) */
  const bildWeg = (bildId: string): AufDerSeite => {
    const v = seite.verweise.find((w) => w.marke !== undefined && w.bild === bildId)
    return v ? { art: 'marke', id: v.id } : { art: 'bild', id: bildId }
  }
  const nimm = (was: AufDerSeite) => void nimmVonDerSeiteMitMeldung(speicher, id, nr, was)
  // Ein eingefügter Ausschnitt mit ✦ lässt sich weiterkopieren; die Kopie zeigt aufs Original (Lernen 1.13)
  const kopierbar = (bildId: string) => {
    const k = kopieVonAusschnitt(seite, bildId)
    return k ? () => kopiere(k) : undefined
  }
  useKopierTaste(gewaehlt && markieren ? (kopierbar(gewaehlt) ?? null) : null)
  useEntfLoescht(
    auswahl?.marke
      ? () => {
          const m = auswahl.marke!.id
          setAuswahl(null)
          void loescheMarkierungMitMeldung(speicher, bestand.texte, id, m)
        }
      : gewaehlt
        ? () => {
            const b = gewaehlt
            setGewaehlt(null)
            nimm(bildWeg(b))
          }
        : textWahl && !bearbeite
          ? () => {
              const t = textWahl
              setTextWahl(null)
              void nimmTextMitMeldung(speicher, id, nr, t)
            }
          : null
  )
  const treffer = (p: { x: number; y: number }): Treffer | null => {
    const m = buch ? markeAn(marken(), p, format) : null
    if (m) return { art: 'marke', id: m.marke.id }
    const t = textAn(seite.texte ?? [], p.x * SEITE_BREITE, p.y * hoehe, (tid) => textHoehen.current.get(tid) ?? 40)
    if (t) return { art: 'text', id: t.id }
    const b = bildAn(seite.bilder, p.x * SEITE_BREITE, p.y * hoehe)
    if (b) return { art: 'bild', id: b.id }
    if (auswahl?.marke) setAuswahl(null)
    setGewaehlt(null)
    setTextWahl(null)
    return null
  }
  const markeAuswahl = (markeId: string): BuchAuswahl | null => {
    const m = marken().find((x) => x.id === markeId)
    return m ? { marke: m, bereich: ausSeitenbreiten(m.bereich, format) } : null
  }
  return (
    <div className="buch-blatt" data-buchseite={nr}>
      <div className="buch-rand" role="group" aria-label={`Verweise auf Seite ${nr}`}>
        {seite.verweise.map((v) =>
          v.marke ? (
            <MarkeKnopf
              key={v.id}
              verweis={v}
              blinkt={hervor === v.y}
              style={{ top: `${(v.y / hoehe) * 100}%` }}
              radierer={werkzeug === 'radierer'}
              onEntfernen={() => {
                setGewaehlt(null)
                nimm({ art: 'marke', id: v.id })
              }}
            />
          ) : null
        )}
      </div>
      <SeitenBlase verweise={seite.verweise} blinktBei={hervor} radierer={werkzeug === 'radierer'} onLoesen={(z) => void loeseSeitenverweise(speicher, id, nr, z && { anhang: z.anhang, seite: z.seite })} />
      <div className="blatt-flaeche pdf-seite zeichnen" style={{ aspectRatio: `1 / ${format}` }} role="group" aria-label={`Buchseite ${nr}`}>
        <LineaturBild art={lineatur} format={format} />
        {hervor !== null && <div className="buch-aufleuchten" style={{ top: `${(hervor / hoehe) * 100}%` }} aria-hidden="true" />}
        {seite.bilder.map((b) => (
          <BildAufBlatt
            key={b.id}
            bild={{ ...b, blatt: '' }}
            format={format}
            aktiv={markieren}
            gewaehlt={gewaehlt === b.id}
            loeschtGleich={haltZiel === b.id}
            uebernimm={gewaehlt === b.id ? uebernahme : null}
            onWahl={() => setGewaehlt(b.id)}
            onAendern={(neu) => aendere((alle) => alle.map((x) => (x.id === neu.id ? ohneBlatt(neu) : x)))}
            onEntfernen={() => {
              setGewaehlt(null)
              nimm(bildWeg(b.id))
            }}
            onKopieren={kopierbar(b.id)}
          />
        ))}
        {[...(seite.texte ?? []), ...(neuerText ? [neuerText] : [])].map((t) => (
          <TextAufBlatt
            key={t.id}
            text={t}
            hoehe={hoehe}
            aktiv={markieren}
            gewaehlt={textWahl === t.id}
            bearbeiten={bearbeite === t.id || neuerText?.id === t.id}
            uebernimm={textWahl === t.id ? uebernahme : null}
            onWahl={() => setTextWahl(t.id)}
            onBearbeiten={() => setBearbeite(t.id)}
            onFertig={(text) => {
              if (neuerText?.id === t.id) {
                setNeuerText(null)
                if (text.trim()) void setzeText(speicher, id, nr, { ...t, text })
                return
              }
              setBearbeite(null)
              if (text === t.text) return
              if (!text.trim()) void nimmTextMitMeldung(speicher, id, nr, t.id)
              else void setzeText(speicher, id, nr, { ...t, text })
            }}
            onAendern={(neu) => void setzeText(speicher, id, nr, neu)}
            onEntfernen={() => {
              setTextWahl(null)
              void nimmTextMitMeldung(speicher, id, nr, t.id)
            }}
            onHoehe={(h) => textHoehen.current.set(t.id, h)}
          />
        ))}
        <TintenEbene
          pfad={tinte}
          format={format}
          werkzeug={werkzeug}
          farbe={farbe}
          nurLesen={nurLesen}
          onStrich={(neu, alle) => {
            markeNachStrich(speicher, id, nr, neu, alle, ziel)
            onGeschrieben?.(nr)
          }}
          onRechteck={(bereich, punkt) => {
            setGewaehlt(null)
            setEinfuegen(null)
            merkeOrt({ buch: id, nr, x: bereich.x * SEITE_BREITE, y: bereich.y * hoehe })
            // Art „Kopieren“ (Nils 2026-12-04): gleich in die Ablage, ohne Menü
            if (markierArt() === 'kopieren' && buch) {
              setAuswahl(null)
              void kopiereBuchStelle(speicher, buch, nr, inSeitenbreiten(bereich, format), farbe)
              return
            }
            setAuswahl({ bereich, punkt })
          }}
          onLeerTippen={nurLesen ? undefined : (punkt, anteil) => {
            const ort = { x: anteil.x * SEITE_BREITE, y: anteil.y * hoehe }
            merkeOrt({ buch: id, nr, ...ort })
            // war gerade etwas gewählt, hebt das Tippen nur die Wahl auf
            const warGewaehlt = !!(gewaehlt || auswahl || textWahl || einfuegen)
            setEinfuegen(warGewaehlt ? null : { punkt, ...ort })
          }}
          treffer={treffer}
          onTippen={(t, punkt) => {
            setUebernahme(null)
            setEinfuegen(null)
            if (t.art === 'text') {
              setAuswahl(null)
              setGewaehlt(null)
              setTextWahl(t.id)
              return
            }
            setTextWahl(null)
            if (t.art === 'bild') {
              setAuswahl(null)
              setGewaehlt(t.id)
              return
            }
            setGewaehlt(null)
            const a = markeAuswahl(t.id)
            if (a) setAuswahl({ ...a, punkt })
          }}
          onAnheben={(t, zeiger) => {
            if (t.art === 'text') {
              setAuswahl(null)
              setGewaehlt(null)
              setTextWahl(t.id)
            } else if (t.art === 'bild') {
              setAuswahl(null)
              setGewaehlt(t.id)
            } else {
              setGewaehlt(null)
              const a = markeAuswahl(t.id)
              if (a) setAuswahl(a)
            }
            setUebernahme(zeiger)
          }}
          onLoeschen={(t) => {
            if (t.art === 'text') {
              setTextWahl(null)
              void nimmTextMitMeldung(speicher, id, nr, t.id)
            } else if (t.art === 'bild') {
              setGewaehlt(null)
              nimm(bildWeg(t.id))
            } else {
              if (auswahl?.marke?.id === t.id) setAuswahl(null)
              void loescheMarkierungMitMeldung(speicher, bestand.texte, id, t.id)
            }
          }}
          onHaltZiel={(t) => setHaltZiel(t?.id ?? null)}
        />
        {buch && <BuchMarken buch={buch} nr={nr} format={format} farbe={farbe} auswahl={auswahl} uebernimm={uebernahme} haltZiel={haltZiel} onAuswahl={setAuswahl} />}
        {einfuegen && (
          <div className="schwebe schwebe-klein reihe symbol-reihe" style={{ left: `max(8px, min(${einfuegen.punkt.x - 50}px, calc(100% - ${kopie ? 220 : 172}px)))`, top: einfuegen.punkt.y + 12 }} onPointerDown={(e) => e.stopPropagation()}>
            {kopie && (
              <SymbolKnopf
                symbol="einfuegen"
                name="Einfügen"
                hinweis="Einfügen: die kopierte Stelle hierher legen (Strg+V)"
                haupt
                onClick={() => {
                  setEinfuegen(null)
                  void fuegeEinMitMeldung(speicher, id, nr, kopie, einfuegen)
                }}
              />
            )}
            <SymbolKnopf
              symbol="text"
              name="Textfeld"
              hinweis="Textfeld hierher: tippen statt schreiben, Formeln mit $…$"
              onClick={() => {
                setEinfuegen(null)
                setNeuerText(neuesTextfeld(einfuegen.x, einfuegen.y))
              }}
            />
            <SymbolKnopf
              symbol="platz"
              name="Platz einfügen"
              hinweis="Platz einfügen: von hier nach unten ziehen, alles darunter rückt mit"
              onClick={() => {
                setEinfuegen(null)
                setPlatzAb(einfuegen.y)
              }}
            />
            <SymbolKnopf symbol="zu" name="Schließen" onClick={() => setEinfuegen(null)} />
          </div>
        )}
        {platzAb !== null && (
          <PlatzZiehen
            ab={platzAb}
            hoehe={hoehe}
            onAbbruch={() => setPlatzAb(null)}
            onFertig={(um) => {
              setPlatzAb(null)
              void fuegePlatzEinMitMeldung(speicher, id, nr, platzAb, um)
            }}
          />
        )}
      </div>
    </div>
  )
}

