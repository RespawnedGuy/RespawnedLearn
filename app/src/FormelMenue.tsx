// Formel in der Mitschrift (Lernen 1.17): Cursor in eine Formel setzen oder sie markieren, dann „Formel“. Das Menü
// setzt Werte ein, vereinfacht oder legt einen Graphen an; das Ergebnis kommt als neue Formelzeile bzw. als
// ```graph-Block unter die Formel. Umstellen bleibt Sache der Studierenden (Nils 2026-12-04).
import { useCallback, useEffect, useState, type ReactNode, type RefObject } from 'react'
import { formelAn, formelZeile, fuegeUnterFormel, graphBlock, liesZahl, type FormelStelle } from '@rl/kern'
import { Dialog, formelInfo, melde, setzeEin, vereinfache, type EditorGriff, type FormelInfo } from '@rl/oberflaeche'
import type { EditorState } from '@codemirror/state'
import { Formel } from './Inhalt'

/** Formel am Cursor oder in der Auswahl; markierter Text ohne `$` gilt selbst als Formel */
export function formelStelle(state: EditorState): FormelStelle | null {
  const r = state.selection.main
  const text = state.doc.toString()
  const f = formelAn(text, r.from, r.to)
  if (f) return f
  const roh = state.sliceDoc(r.from, r.to)
  const latex = roh.trim()
  if (r.empty || !latex || latex.includes('\n')) return null
  return { von: r.from, bis: r.to, latex, block: false }
}

/** Was „Formel“ in der Mitschrift tut: Menü öffnen, Ergebnis einfügen (mit Rückgängig in der Meldung und über Strg+Z) */
export function useFormelMenue(griff: RefObject<EditorGriff | null>): { oeffne: () => void; menue: ReactNode } {
  const [stelle, setStelle] = useState<FormelStelle | null>(null)
  const oeffne = useCallback(() => {
    const v = griff.current?.view()
    const f = v ? formelStelle(v.state) : null
    if (!f) return melde('Erst den Cursor in eine Formel ($…$) setzen oder die Formel markieren.')
    setStelle(f)
  }, [griff])

  const einfuegen = (einschub: string, was: string) => {
    const v = griff.current?.view()
    if (!v || !stelle) return
    const text = v.state.doc.toString()
    // Hat sich der Text unter dem Menü geändert, die Formel neu suchen
    const f = text.slice(stelle.von, stelle.bis).includes(stelle.latex) ? stelle : formelAn(text, stelle.von)
    if (!f) return melde('Die Formel ist nicht mehr da.')
    const r = fuegeUnterFormel(text, f, einschub)
    const von = r.von - 2
    const neu = r.text.slice(von, r.bis)
    v.dispatch({ changes: { from: von, insert: neu }, selection: { anchor: r.bis }, scrollIntoView: true, userEvent: 'input.formel' })
    setStelle(null)
    melde(was, () => {
      const jetzt = griff.current?.view()
      if (jetzt && jetzt.state.sliceDoc(von, von + neu.length) === neu) jetzt.dispatch({ changes: { from: von, to: von + neu.length, insert: '' } })
    })
  }

  const menue = stelle ? <FormelMenue formel={stelle} onZu={() => setStelle(null)} onEinfuegen={einfuegen} /> : null
  return { oeffne, menue }
}

export function FormelMenue({ formel, onZu, onEinfuegen }: { formel: FormelStelle; onZu: () => void; onEinfuegen: (einschub: string, meldung: string) => void }) {
  const [info, setInfo] = useState<FormelInfo | null | 'laedt'>('laedt')
  const [felder, setFelder] = useState<Record<string, string>>({})
  const [hinweis, setHinweis] = useState<string | null>(null)
  const [laeuft, setLaeuft] = useState(false)
  useEffect(() => {
    let weg = false
    formelInfo(formel.latex).then(
      (i) => !weg && setInfo(i),
      () => !weg && setInfo(null)
    )
    return () => {
      weg = true
    }
  }, [formel.latex])

  const bereit = info !== 'laedt' && info !== null ? info : null
  const werte: Record<string, number> = {}
  for (const v of bereit?.variablen ?? []) {
    const n = liesZahl(felder[v.name] ?? '')
    if (n !== null) werte[v.name] = n
  }
  const hatWerte = Object.keys(werte).length > 0

  const einsetzen = async () => {
    if (!hatWerte || laeuft) return
    setLaeuft(true)
    const r = await setzeEin(formel.latex, werte)
    setLaeuft(false)
    if ('fehler' in r) return setHinweis(r.fehler)
    onEinfuegen(formelZeile(r.latex), 'Ergebnis eingefügt')
  }
  const vereinfachen = async () => {
    if (laeuft) return
    setLaeuft(true)
    const r = await vereinfache(formel.latex)
    setLaeuft(false)
    if ('fehler' in r) return setHinweis(r.fehler)
    if (r.latex.replace(/\s/g, '') === formel.latex.replace(/\s/g, '')) return setHinweis('Einfacher geht es nicht.')
    onEinfuegen(formelZeile(r.latex), 'Vereinfacht eingefügt')
  }
  const graph = () => {
    if (!bereit) return
    const latex = new Map(bereit.rechtsVariablen.map((v) => [v.name, v.latex]))
    const block = graphBlock(formel.latex, bereit.rechtsVariablen.map((v) => v.name), (n) => latex.get(n) ?? n, werte)
    onEinfuegen(block, 'Graph eingefügt')
  }

  return (
    <Dialog titel="Formel" onZu={onZu}>
      <Formel tex={formel.latex} block />
      {info === 'laedt' && <p className="klein-leise">Rechner wird geladen …</p>}
      {info === null && <p className="klein-leise">Diese Formel kann der Rechner nicht lesen.</p>}
      {bereit && bereit.variablen.length > 0 && (
        <div className="formel-felder">
          {bereit.variablen.map((v) => (
            <label key={v.name} className="formel-feld">
              <span className="formel-feld-name">
                <Formel tex={v.latex} />
              </span>
              <input
                className="eingabe"
                inputMode="decimal"
                aria-label={`Wert für ${v.name}`}
                placeholder="Wert"
                value={felder[v.name] ?? ''}
                onChange={(e) => {
                  setHinweis(null)
                  setFelder((f) => ({ ...f, [v.name]: e.target.value }))
                }}
                onKeyDown={(e) => {
                  // Enter nicht an den Editor dahinter durchreichen (sonst ersetzt er die Markierung)
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void einsetzen()
                  }
                }}
              />
            </label>
          ))}
        </div>
      )}
      {hinweis && (
        <p className="klein-leise" role="status">
          {hinweis}
        </p>
      )}
      <div className="dialog-knoepfe">
        <button type="button" className="knopf still" disabled={!bereit || laeuft} onClick={() => void vereinfachen()}>
          Vereinfachen
        </button>
        <button type="button" className="knopf still" disabled={!bereit || !bereit.rechtsVariablen.length} onClick={graph}>
          Graph
        </button>
        <button type="button" className="knopf haupt" disabled={!hatWerte || laeuft} onClick={() => void einsetzen()}>
          Einsetzen
        </button>
      </div>
    </Dialog>
  )
}
