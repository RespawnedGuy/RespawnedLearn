// Mathematik zum Zeichnen eines Graphen: abtasten mit Lücken an Polstellen, senkrechten Bereich wählen, runde
// Achsenschritte, Nullstellen. Rein; die Funktion kommt als `(x) => y` (meist `mathjsonWert`).

export type Punkt = [number, number]

/**
 * Tastet `f` auf [von, bis] ab und teilt die Kurve in Stücke: Wo `f` nicht endlich ist oder zwischen zwei Punkten ein
 * Pol liegt (Vorzeichenwechsel mit riesigem Sprung, Mitte noch größer), endet ein Stück. Zwischen zwei Punkten mit
 * starkem Knick wird einmal verfeinert, damit steile Stellen glatt aussehen.
 */
export function abtasten(f: (x: number) => number, von: number, bis: number, n = 400): Punkt[][] {
  const stuecke: Punkt[][] = []
  let stueck: Punkt[] = []
  const schritt = (bis - von) / n
  const ende = () => {
    if (stueck.length) stuecke.push(stueck)
    stueck = []
  }
  let vorher: Punkt | null = null
  for (let i = 0; i <= n; i++) {
    const x = i === n ? bis : von + i * schritt
    const y = f(x)
    if (!Number.isFinite(y)) {
      ende()
      vorher = null
      continue
    }
    if (vorher) {
      const xm = (vorher[0] + x) / 2
      const ym = f(xm)
      if (!Number.isFinite(ym) || (Math.sign(vorher[1]) * Math.sign(y) < 0 && wechsel(f, vorher[0], vorher[1], x, y).art === 'pol')) {
        ende()
      } else if (knick(vorher[1], ym, y)) {
        stueck.push([xm, ym])
      }
    }
    stueck.push([x, y])
    vorher = [x, y]
  }
  ende()
  return stuecke
}

/**
 * Was zwischen zwei Punkten mit verschiedenem Vorzeichen liegt: Bisektion bis auf Rechengenauigkeit. Wird der Betrag an
 * den Enden kleiner, ist es eine Nullstelle, wird er größer (oder nicht endlich), ein Pol.
 */
export function wechsel(f: (x: number) => number, a: number, fa: number, b: number, fb: number): { art: 'null' | 'pol'; x: number } {
  const start = Math.min(Math.abs(fa), Math.abs(fb))
  for (let k = 0; k < 100; k++) {
    const m = (a + b) / 2
    if (m <= Math.min(a, b) || m >= Math.max(a, b)) break
    const fm = f(m)
    if (!Number.isFinite(fm)) return { art: 'pol', x: m }
    if (fm === 0) return { art: 'null', x: m }
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m
      fa = fm
    } else {
      b = m
      fb = fm
    }
  }
  const x = Math.abs(fa) <= Math.abs(fb) ? a : b
  return { art: Math.min(Math.abs(fa), Math.abs(fb)) > start ? 'pol' : 'null', x }
}

function knick(a: number, m: number, b: number): boolean {
  const gerade = (a + b) / 2
  return Math.abs(m - gerade) > 0.05 * (Math.abs(a - b) + 1e-12)
}

/**
 * Senkrechter Bereich aus den Kurven: zwischen 2 % und 98 % der Werte, damit eine Polstelle nicht alles plattdrückt,
 * mit 10 % Rand; liegt die Null nah, wird sie mitgenommen.
 */
export function yBereich(kurven: Punkt[][][]): [number, number] {
  const ys = kurven.flat(2).map((p) => p[1]).filter(Number.isFinite).sort((a, b) => a - b)
  if (!ys.length) return [-10, 10]
  const q = (p: number) => ys[Math.min(ys.length - 1, Math.max(0, Math.round(p * (ys.length - 1))))]
  let lo = q(0.02)
  let hi = q(0.98)
  if (hi - lo < 1e-12) {
    const d = Math.abs(lo) || 1
    return [lo - d, hi + d]
  }
  const spanne = hi - lo
  if (lo > 0 && lo < spanne * 0.5) lo = 0
  if (hi < 0 && -hi < spanne * 0.5) hi = 0
  const rand = (hi - lo) * 0.1
  return [lo - rand, hi + rand]
}

/** Runde Achsenschritte (1, 2, 5 mal Zehnerpotenz), etwa `ziel` Stück im Bereich */
export function achsenSchritte(von: number, bis: number, ziel = 6): number[] {
  const spanne = bis - von
  if (!(spanne > 0) || !Number.isFinite(spanne)) return []
  const roh = spanne / ziel
  const zehner = 10 ** Math.floor(Math.log10(roh))
  const faktor = roh / zehner
  const schritt = (faktor < 1.5 ? 1 : faktor < 3.5 ? 2 : faktor < 7.5 ? 5 : 10) * zehner
  const out: number[] = []
  for (let k = Math.ceil(von / schritt); k * schritt <= bis + schritt * 1e-9; k++) {
    // Rechenrauschen wegrunden (0.30000000000000004 → 0.3)
    out.push(Number((k * schritt).toPrecision(12)))
  }
  return out
}

/** Nullstellen auf [von, bis] über Vorzeichenwechsel und Bisektion; Pole zählen nicht */
export function nullstellen(f: (x: number) => number, von: number, bis: number, n = 400): number[] {
  const out: number[] = []
  const schritt = (bis - von) / n
  let xa = von
  let ya = f(xa)
  for (let i = 1; i <= n; i++) {
    const xb = i === n ? bis : von + i * schritt
    const yb = f(xb)
    if (ya === 0) neu(xa)
    else if (Number.isFinite(ya) && Number.isFinite(yb) && Math.sign(ya) * Math.sign(yb) < 0) {
      const w = wechsel(f, xa, ya, xb, yb)
      if (w.art === 'null') neu(w.x)
    }
    xa = xb
    ya = yb
  }
  if (ya === 0) neu(xa)
  return out

  function neu(x: number) {
    const r = Number(x.toPrecision(10))
    if (!out.some((o) => Math.abs(o - r) <= Math.abs(schritt) / 2)) out.push(r)
  }
}
