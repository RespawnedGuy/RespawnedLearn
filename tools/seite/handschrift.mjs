// Einfache Strichschrift: zeichnet Formeln mit der Maus, damit die Bilder der Startseite echte Tinte der App zeigen.
// Jede Glyphe ist eine Liste von Strichen in einem Kasten der Höhe 1 (y nach unten), w = Breite.
const kreis = (cx, cy, rx, ry, a0, a1, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)] })
export const G = {
  U: { w: .62, s: [[[0, 0], [0, .7], [.1, .93], [.3, 1], [.5, .93], [.6, .7], [.6, 0]]] },
  W: { w: .78, s: [[[0, 0], [.18, 1], [.36, .35], [.54, 1], [.74, 0]]] },
  '=': { w: .55, s: [[[0, .42], [.5, .4]], [[0, .66], [.5, .64]]] },
  '/': { w: .45, s: [[[.4, -.05], [0, 1.05]]] },
  Q: { w: .7, s: [kreis(.32, .5, .32, .5, -90, 275), [[.38, .72], [.68, 1.05]]] },
  V: { w: .62, s: [[[0, 0], [.3, 1], [.6, 0]]] },
  J: { w: .5, s: [[[.45, 0], [.45, .78], [.33, .97], [.14, .97], [0, .8]]] },
  C: { w: .6, s: [kreis(.32, .5, .32, .5, -40, -320)] },
  1: { w: .4, s: [[[.05, .22], [.25, 0], [.25, 1]]] },
  '·': { w: .3, s: [[[.1, .5], [.14, .53], [.1, .55]]] },
  ' ': { w: .2, s: [] },
  x: { w: .5, s: [[[0, .4], [.5, 1]], [[.5, .4], [0, 1]]] },
  '-': { w: .4, s: [[[0, .68], [.4, .67]]] },
  p: { w: .5, s: [[[0, .4], [0, 1.3]], kreis(.25, .68, .25, .28, -180, 180)] },
  q: { w: .5, s: [kreis(.25, .68, .25, .28, 0, 360), [[.5, .4], [.5, 1.3], [.62, 1.2]]] },
  2: { w: .5, s: [[[0, .2], [.15, .03], [.38, .02], [.5, .2], [.45, .42], [0, 1], [.55, 1]]] },
  '²': { w: .3, s: [[[0, -.05], [.08, -.15], [.2, -.15], [.27, -.05], [.24, .07], [0, .35], [.3, .35]]] },
  4: { w: .5, s: [[[.4, 1], [.4, 0], [0, .65], [.55, .65]]] },
  '±': { w: .5, s: [[[.25, .25], [.25, .7]], [[.03, .48], [.47, .47]], [[.03, .9], [.47, .89]]] },
  '√': { w: .5, s: [[[0, .62], [.1, .56], [.26, 1], [.46, -.12], [2.6, -.12]]] },
}
// Striche für einen Text ab (x, y) mit Zeichenhöhe h, leicht geneigt und gezittert
export function text(str, x, y, h) {
  const out = []; let cx = x
  for (const ch of str) { const g = G[ch]; for (const s of g.s) out.push(s.map(([px, py]) => [cx + (px + (1 - py) * .12) * h + (Math.random() - .5) * 1.2, y + py * h + (Math.random() - .5) * 1.2])); cx += (g.w + .1) * h }
  return out
}
// Zieht die Striche mit gedrückter Maustaste (Werkzeug Stift muss aktiv sein)
export async function zeichne(p, striche) {
  for (const s of striche) {
    await p.mouse.move(...s[0]); await p.mouse.down(); await p.mouse.move(s[0][0]+.5, s[0][1]+.5)
    for (let i = 1; i < s.length; i++) await p.mouse.move(...s[i], { steps: 4 })
    await p.mouse.up(); await p.waitForTimeout(30)
  }
}
