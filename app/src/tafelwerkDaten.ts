// Tafelwerk (Vertrag Lernen 1.13, 1.16): Tabs anlegen und weglegen, Bausteine hineinlegen oder ablehnen. Ein Tab ist ein
// Notizbuch mit `art: tafelwerk`; hineingelegt wird wie beim Einfügen, als Ausschnitt mit ✦-Verweis aufs Original.
import { useMemo } from 'react'
import { A4, absatzAmAnker, blattFormat, buchDokument, buchSeiteJson, buchSeitenNummern, imTafelwerk, liesBuchSeite, liesNein, liesTinte, neinZeile, pfade, setzeFeld, strichLage, tafeln, textAmEnde, ulid, type Baustein, type Bestand, type BuchText, type Eintrag, type Kopie } from '@rl/kern'
import { ausschnitt, geraet, melde, useDaten, type Speicher } from '@rl/oberflaeche'
import { fuegeAnsEnde, verhaeltnisVon } from './kopieren'

/** Neuer Tab, ohne Lineatur, ohne Modul (das Tafelwerk gehört allen Modulen) */
export async function neuerTab(speicher: Speicher, titel: string): Promise<string> {
  const id = ulid()
  await speicher.schreibe(pfade.buch(id), buchDokument({ id, titel: titel.trim() || 'Neuer Tab', lineatur: 'leer', art: 'tafelwerk', erstellt: new Date().toISOString() }))
  return id
}

/** Tab weglegen oder zurückholen (`status: archiviert`); gelöscht wird nichts */
export async function legeTabWeg(speicher: Speicher, id: string, weg: boolean) {
  await speicher.aendere(pfade.buch(id), (t) => setzeFeld(setzeFeld(t, 'status', weg ? 'archiviert' : undefined), 'geaendert', new Date().toISOString()))
}

/** Weggelegte Tabs, die zuletzt geänderten zuerst */
export function weggelegteTabs(dokumente: Iterable<Eintrag>): Eintrag[] {
  return [...dokumente]
    .filter((e) => e.typ === 'notizbuch' && e.felder.art === 'tafelwerk' && e.felder.status === 'archiviert')
    .sort((a, b) => String(b.felder.geaendert ?? '').localeCompare(String(a.felder.geaendert ?? '')))
}

/** Kopie einer Markierung: im Buch folgt das Verhältnis aus dem Bereich, im Skript aus dem Seitenbild */
export async function kopieVonBaustein(speicher: Speicher, bestand: Bestand, b: Baustein): Promise<Kopie | null> {
  const doc = bestand.dokumente.get(b.anhang)
  if (!doc) return null
  const { bereich, seite, id } = b.marke
  let verhaeltnis = bereich.b > 0 ? bereich.h / bereich.b : 0.5
  if (doc.typ !== 'notizbuch') {
    const src = await ausschnitt(speicher, String(doc.felder.datei ?? ''), seite, bereich, 600)
    if (src) verhaeltnis = await verhaeltnisVon(src)
  }
  return { anhang: b.anhang, seite, bereich: { ...bereich }, marke: id, verhaeltnis }
}

/**
 * Textstelle einer Mitschrift ans Ende eines Tabs (Lernen 1.16): als Textfeld mit `anhang` und `marke`, die Abschrift
 * des Absatzes in `text`. Passt es nicht mehr auf die letzte Seite, oben auf die nächste. Liefert das Rückgängig.
 */
export async function textInsTafelwerk(speicher: Speicher, bestand: Bestand, b: Baustein, tab: string): Promise<() => Promise<void>> {
  const doc = bestand.dokumente.get(b.anhang)
  const abschrift = (doc && b.marke.anker ? absatzAmAnker(doc.rumpf, b.marke.anker) : null) || b.titel || 'Stelle aus der Mitschrift'
  const da = buchSeitenNummern(speicher.pfade(), tab)
  let nr = da[da.length - 1] ?? 1
  const lage = (n: number) => {
    const s = liesBuchSeite(speicher.text(pfade.buchSeite(tab, n)))
    const tinte = speicher.text(pfade.buchTinte(tab, n)) ?? ''
    return textAmEnde(s.bilder, liesTinte(tinte).map(strichLage), s.texte ?? [], abschrift, blattFormat(tinte))
  }
  let ort = lage(nr)
  if (!ort) {
    nr += 1
    ort = lage(nr) ?? textAmEnde([], [], [], '', A4)!
  }
  const t: BuchText = { id: `t${ulid().slice(-7).toLowerCase()}`, ...ort, text: abschrift, am: new Date().toISOString(), anhang: b.anhang, marke: b.marke.id }
  const seite = pfade.buchSeite(tab, nr)
  await speicher.aendere(seite, (alt) => {
    const s = liesBuchSeite(alt)
    return buchSeiteJson({ ...s, texte: [...(s.texte ?? []), t] })
  })
  return () =>
    speicher.aendere(seite, (alt) => {
      const s = liesBuchSeite(alt)
      return (s.texte ?? []).some((x) => x.id === t.id) ? buchSeiteJson({ ...s, texte: (s.texte ?? []).filter((x) => x.id !== t.id) }) : alt
    })
}

/** Baustein ans Ende eines Tabs legen, mit Meldung und Rückgängig */
export async function insTafelwerk(speicher: Speicher, bestand: Bestand, b: Baustein, tab: string) {
  const titel = bestand.dokumente.get(tab)?.titel ?? 'Tafelwerk'
  if (b.marke.anker !== undefined) {
    const zurueck = await textInsTafelwerk(speicher, bestand, b, tab)
    melde(`Steht jetzt in „${titel}“.`, () => void zurueck())
    return
  }
  const k = await kopieVonBaustein(speicher, bestand, b)
  if (!k) return
  const { zurueck } = await fuegeAnsEnde(speicher, tab, k)
  melde(`Steht jetzt in „${titel}“.`, () => void zurueck())
}

/** „Nein“: in die Datei dieses Geräts, nur anhängen (Lernen 1.13) */
export async function nichtInsTafelwerk(speicher: Speicher, b: Baustein, g = geraet()) {
  const zeile = neinZeile(b.anhang, b.marke.id, new Date().toISOString())
  await speicher.aendere(pfade.tafelNein(g), (alt) => (alt && !alt.endsWith('\n') ? alt + '\n' : alt) + zeile)
}

/** Tabs, was darin liegt (Baustein → Tabs) und was abgelehnt ist; gerechnet, nicht gespeichert */
export function useTafelwerk() {
  const { bestand } = useDaten()
  return useMemo(() => {
    const tabs = tafeln(bestand.dokumente.values())
    // auch weggelegte Tabs zählen, damit ein Baustein darin nicht wieder angeboten wird
    const alleTabs = new Set([...bestand.dokumente.values()].filter((e) => e.typ === 'notizbuch' && e.felder.art === 'tafelwerk').map((e) => e.id))
    return { tabs, alleTabs, drin: imTafelwerk(bestand.texte, alleTabs), nein: liesNein(bestand.texte) }
  }, [bestand])
}
