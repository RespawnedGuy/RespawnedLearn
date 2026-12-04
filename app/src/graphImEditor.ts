// Graph-Block (Vertrag Lernen 1.17) im Editor der Mitschrift: unter jedem ```graph-Block zeichnet die App den Graphen.
// Der Block bleibt lesbarer Text; ein Schieber ändert nur seine Wertzeile, so dass Rückgängig (Strg+Z) wie beim
// Tippen wirkt. Blockwidgets müssen aus einem StateField kommen, ein ViewPlugin darf keine liefern.
import { StateField, type EditorState, type Range } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { graphBloecke, liesGraph, setzeWert } from '@rl/kern'
import { GraphAnsicht, graphHoehe } from './Graph'

const wurzeln = new WeakMap<HTMLElement, Root>()

/** Ändert einen Wert im Block, der direkt über dem Widget steht; nur der Teil, der sich ändert, damit der Cursor bleibt */
export function setzeWertImEditor(view: EditorView, pos: number, name: string, wert: number) {
  const bloecke = graphBloecke(view.state.doc.toString())
  const block = bloecke.find((b) => b.bis === pos) ?? bloecke.filter((b) => b.bis <= pos).pop()
  if (!block) return
  const neu = setzeWert(block.inhalt, name, wert)
  if (neu === block.inhalt) return
  let a = 0
  while (a < neu.length && a < block.inhalt.length && neu[a] === block.inhalt[a]) a++
  let e = 0
  while (e < neu.length - a && e < block.inhalt.length - a && neu[neu.length - 1 - e] === block.inhalt[block.inhalt.length - 1 - e]) e++
  view.dispatch({
    changes: { from: block.inhaltVon + a, to: block.inhaltBis - e, insert: neu.slice(a, neu.length - e) },
    userEvent: 'input.graph'
  })
}

class GraphWidget extends WidgetType {
  constructor(readonly inhalt: string) {
    super()
  }

  eq(o: GraphWidget) {
    return o.inhalt === this.inhalt
  }

  get estimatedHeight() {
    return graphHoehe(liesGraph(this.inhalt))
  }

  toDOM(view: EditorView) {
    const dom = document.createElement('div')
    dom.className = 'cm-graph'
    dom.contentEditable = 'false'
    wurzeln.set(dom, createRoot(dom))
    this.zeichne(dom, view)
    return dom
  }

  updateDOM(dom: HTMLElement, view: EditorView) {
    if (!wurzeln.has(dom)) return false
    this.zeichne(dom, view)
    return true
  }

  private zeichne(dom: HTMLElement, view: EditorView) {
    wurzeln.get(dom)!.render(
      createElement(GraphAnsicht, {
        inhalt: this.inhalt,
        onWert: (name: string, wert: number) => setzeWertImEditor(view, view.posAtDOM(dom), name, wert),
        onGroesse: () => view.requestMeasure()
      })
    )
  }

  destroy(dom: HTMLElement) {
    const w = wurzeln.get(dom)
    wurzeln.delete(dom)
    // nicht mitten in einem Update von CodeMirror oder React aushängen
    if (w) queueMicrotask(() => w.unmount())
  }

  ignoreEvent() {
    return true
  }
}

function graphen(state: EditorState): DecorationSet {
  const text = state.doc.toString()
  if (!text.includes('```graph')) return Decoration.none
  const deko: Range<Decoration>[] = graphBloecke(text).map((b) => Decoration.widget({ widget: new GraphWidget(b.inhalt), block: true, side: 1 }).range(b.bis))
  return Decoration.set(deko)
}

export const graphImEditor = StateField.define<DecorationSet>({
  create: graphen,
  update: (v, tr) => (tr.docChanged ? graphen(tr.state) : v),
  provide: (f) => EditorView.decorations.from(f)
})
