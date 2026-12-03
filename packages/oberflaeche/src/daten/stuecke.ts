// Große Dateien in Stücken lesen. Unter Android läuft jede Antwort des Rust-Teils als `byte[]` durch den Java-Speicher
// der App, der dort auf 256 MB begrenzt ist; ein Skript mit 316 MB in einem Stück beendete die App beim Start
// (OutOfMemoryError in wry `RustWebViewClient.shouldInterceptRequest`, Pixel 10, 2026-12-03). Gegenstück in Rust:
// `ordner::lesen_teil`, das nie mehr als `MAX_TEIL` liefert.

/** Größtes Stück je Aufruf, wie `ordner::MAX_TEIL` in Rust */
export const MAX_TEIL = 8 * 1024 * 1024

/** Liest Stück für Stück, bis eines kürzer ist als verlangt; eine kleine Datei braucht also genau einen Aufruf */
export async function liesInStuecken(lies: (ab: number, laenge: number) => Promise<Uint8Array>, stueck = MAX_TEIL): Promise<Uint8Array> {
  const teile: Uint8Array[] = []
  let ab = 0
  for (;;) {
    const t = await lies(ab, stueck)
    teile.push(t)
    ab += t.length
    if (t.length < stueck) break
  }
  if (teile.length === 1) return teile[0]
  const ganz = new Uint8Array(ab)
  let pos = 0
  for (const t of teile) {
    ganz.set(t, pos)
    pos += t.length
  }
  return ganz
}

/** Zerlegt den Bereich [begin, end) in Stücke von höchstens `max` Bytes */
export function teileAuf(begin: number, end: number, max = MAX_TEIL): [number, number][] {
  const out: [number, number][] = []
  for (let a = begin; a < end; a += max) out.push([a, Math.min(end, a + max)])
  return out
}
