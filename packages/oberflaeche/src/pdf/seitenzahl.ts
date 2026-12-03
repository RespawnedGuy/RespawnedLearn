// Seitenzahl eines PDFs, ohne das Dokument im Speicher zu behalten. Übersicht und Modulkacheln brauchen sie für jedes
// Skript aller Module. Früher lud die App dafür alle PDFs gleichzeitig ganz und behielt sie bis zum Ende; mit vielen
// großen Skripten lief die WebView am Handy über, und Android beendete die App kurz nach dem Start.
//
// Darum: je Gerät gemerkt (Pfad und Größe als Schlüssel, nichts im Datenordner), fehlende eins nach dem anderen gezählt
// und sofort wieder freigegeben, ein offenes Dokument direkt gefragt.

const SCHLUESSEL = 'rl.seitenzahlen'

/** Was die Seitenzahl braucht; in der App aus pdf.ts, im Test nachgebaut */
export interface Zaehler {
  /** Größe der Datei laut Dateiliste, undefined = unbekannt (dann wird nicht gemerkt) */
  groesse(pfad: string): number | undefined
  /** Seitenzahl des schon offenen Dokuments, sonst undefined (lädt nichts) */
  offen(pfad: string): Promise<number> | undefined
  /** Lädt die Datei, zählt die Seiten und gibt alles wieder frei */
  zaehle(pfad: string): Promise<number>
}

/** Gemerkte Zahlen dieses Geräts: `pfad|groesse` → Seiten */
export interface Merkliste {
  lies(): Record<string, number>
  schreib(m: Record<string, number>): void
}

export const merklisteImBrowser: Merkliste = {
  lies() {
    try {
      const m = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '{}') as unknown
      return m && typeof m === 'object' && !Array.isArray(m) ? (m as Record<string, number>) : {}
    } catch {
      return {}
    }
  },
  schreib(m) {
    try {
      localStorage.setItem(SCHLUESSEL, JSON.stringify(m))
    } catch {
      // voll oder gesperrt: dann wird beim nächsten Start neu gezählt
    }
  }
}

/** Baut `seitenzahl(pfad)`: gemerkt, sonst offen, sonst gezählt, immer nur eine Datei zur Zeit */
export function seitenzahlMitMerken(z: Zaehler, merk: Merkliste): (pfad: string) => Promise<number> {
  let reihe: Promise<unknown> = Promise.resolve()
  const laufend = new Map<string, Promise<number>>()
  return (pfad) => {
    const g = z.groesse(pfad)
    const schluessel = g === undefined ? null : `${pfad}|${g}`
    const gemerkt = schluessel ? merk.lies()[schluessel] : undefined
    if (typeof gemerkt === 'number' && gemerkt > 0) return Promise.resolve(gemerkt)
    const vorhanden = laufend.get(pfad)
    if (vorhanden) return vorhanden
    const p = reihe
      .then(() => z.offen(pfad) ?? z.zaehle(pfad))
      .then((n) => {
        if (schluessel && n > 0) {
          // alte Einträge derselben Datei (andere Größe) fallen weg
          const m = Object.fromEntries(Object.entries(merk.lies()).filter(([k]) => !k.startsWith(`${pfad}|`)))
          merk.schreib({ ...m, [schluessel]: n })
        }
        return n
      })
      .finally(() => laufend.delete(pfad))
    laufend.set(pfad, p)
    reihe = p.catch(() => 0)
    return p
  }
}
