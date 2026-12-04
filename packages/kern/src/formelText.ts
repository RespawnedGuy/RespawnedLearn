// Formeln im Markdown einer Mitschrift (Lernen 1.17): die Formel an der Cursorstelle finden, ein Ergebnis als neue
// Formelzeile darunter setzen, Zahlen deutsch schreiben. Rein, ohne Rechenbibliothek; gerechnet wird in `oberflaeche`.

export interface FormelStelle {
  /** Lage im ganzen Text, samt `$`-Zeichen */
  von: number
  bis: number
  /** LaTeX ohne `$` */
  latex: string
  /** `$$…$$` (eigene Zeile) oder `$…$` im Satz */
  block: boolean
}

/** Alle Formeln eines Textes; Codeblöcke (```) zählen nicht */
export function formeln(text: string): FormelStelle[] {
  const out: FormelStelle[] = []
  const code = codeBereiche(text)
  const imCode = (i: number) => code.some(([a, b]) => i >= a && i < b)
  const re = /\$\$([\s\S]+?)\$\$|(?<![\\$])\$(?!\s)([^$\n]+?)(?<!\s)\$(?!\d)/g
  for (const m of text.matchAll(re)) {
    if (imCode(m.index!)) continue
    const latex = (m[1] ?? m[2]).trim()
    if (latex) out.push({ von: m.index!, bis: m.index! + m[0].length, latex, block: m[1] !== undefined })
  }
  return out
}

/** Die Formel, in der der Cursor steht oder die eine Auswahl berührt */
export function formelAn(text: string, von: number, bis = von): FormelStelle | null {
  return formeln(text).find((f) => von <= f.bis && bis >= f.von) ?? null
}

/** Bereiche von Codeblöcken ``` … ``` */
export function codeBereiche(text: string): [number, number][] {
  const out: [number, number][] = []
  const re = /^```.*$/gm
  let start: number | null = null
  for (const m of text.matchAll(re)) {
    if (start === null) start = m.index!
    else {
      out.push([start, m.index! + m[0].length])
      start = null
    }
  }
  if (start !== null) out.push([start, text.length])
  return out
}

/**
 * Neue Zeile unter der Formel: hinter das Ende der Zeile, in der die Formel endet, mit Leerzeile davor, damit sie ein
 * eigener Absatz wird. Liefert den neuen Text und die Stelle hinter dem Eingefügten (für den Cursor).
 */
export function fuegeUnterFormel(text: string, formel: FormelStelle, einschub: string): { text: string; von: number; bis: number } {
  const ende = text.indexOf('\n', formel.bis)
  const stelle = ende === -1 ? text.length : ende
  const vorne = `\n\n${einschub}`
  return { text: text.slice(0, stelle) + vorne + text.slice(stelle), von: stelle + 2, bis: stelle + vorne.length }
}

/** Formelzeile `$$…$$` */
export const formelZeile = (latex: string) => `$$${latex}$$`

/** Zahl für LaTeX mit deutschem Komma (`0{,}01`), höchstens 6 gültige Stellen, sehr groß/klein als Zehnerpotenz */
export function zahlLatex(n: number): string {
  if (!Number.isFinite(n)) return n > 0 ? '\\infty' : n < 0 ? '-\\infty' : '\\text{?}'
  if (n === 0) return '0'
  const b = Math.abs(n)
  if (b >= 1e6 || b < 1e-3) {
    const exp = Math.floor(Math.log10(b))
    let mant = Number((n / 10 ** exp).toPrecision(4))
    let e = exp
    if (Math.abs(mant) >= 10) {
      mant /= 10
      e++
    }
    return `${komma(String(mant))} \\cdot 10^{${e}}`
  }
  return komma(String(Number(n.toPrecision(6))))
}

const komma = (s: string) => s.replace('.', '{,}')

/** Zahl aus Eingabe oder Datei lesen: Komma oder Punkt, Leerzeichen erlaubt; sonst null */
export function liesZahl(s: string): number | null {
  const t = s.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
