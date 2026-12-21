import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Keyboard } from 'lucide-react'
import { Boton, Dialogo } from './ui'
import { conModificador, esEditable, hayDialogoAbierto, ZONA_FILTROS } from '../lib/useAtajosTabla'

/** Destinos de «g» + letra, en el orden del menú del Administrador. */
const IR_A: Record<string, string> = { p: '/admin', c: '/admin/citas', a: '/admin/catalogo', e: '/admin/personal' }

const GRUPOS: { titulo: string; atajos: { teclas: string[][]; texto: string }[] }[] = [
  {
    titulo: 'En las tablas',
    atajos: [
      { teclas: [['j'], ['↓']], texto: 'Fila siguiente' },
      { teclas: [['k'], ['↑']], texto: 'Fila anterior' },
      { teclas: [['Enter'], ['o']], texto: 'Abrir la fila' },
      { teclas: [['/']], texto: 'Ir al filtro o a la búsqueda' },
      { teclas: [['Esc']], texto: 'Salir del filtro o cerrar la edición' },
    ],
  },
  {
    titulo: 'Ir a',
    atajos: [
      { teclas: [['g', 'p']], texto: 'Panel' },
      { teclas: [['g', 'c']], texto: 'Citas' },
      { teclas: [['g', 'a']], texto: 'Catálogo' },
      { teclas: [['g', 'e']], texto: 'Personal (equipo)' },
      { teclas: [['?']], texto: 'Ver estos atajos' },
    ],
  },
]

/** Lleva el foco al primer control de filtro de la pantalla (abre «Filtrar» si está plegado). */
function enfocarFiltro(): boolean {
  const zona = document.querySelector<HTMLElement>(`#contenido :is(${ZONA_FILTROS})`)
  if (!zona) return false
  if (zona instanceof HTMLDetailsElement && !zona.open) zona.open = true
  const control = zona.querySelector<HTMLElement>('input, select, textarea')
  if (!control) return false
  control.focus()
  return true
}

/**
 * Atajos globales del Administrador: «/» al filtro, «?» abre la ayuda, «g» + letra cambia de sección.
 * Se monta una vez por pantalla, en las acciones del encabezado; el botón solo se ve en escritorio.
 */
export function AtajosTeclado() {
  const [abierto, setAbierto] = useState(false)
  const navegar = useNavigate()
  const g = useRef(0)

  useEffect(() => {
    function alPulsar(e: KeyboardEvent) {
      if (e.defaultPrevented || conModificador(e) || esEditable(e.target) || hayDialogoAbierto()) return
      if (g.current && Date.now() - g.current < 1000 && IR_A[e.key]) {
        e.preventDefault()
        g.current = 0
        navegar(IR_A[e.key])
        return
      }
      g.current = e.key === 'g' ? Date.now() : 0
      if (e.key === '?') { e.preventDefault(); setAbierto(true) }
      else if (e.key === '/' && enfocarFiltro()) e.preventDefault()
    }
    document.addEventListener('keydown', alPulsar)
    return () => document.removeEventListener('keydown', alPulsar)
  }, [navegar])

  return (
    <>
      <Boton variante="ghost" pequeno icono={Keyboard} className="pc-atajos__boton" aria-keyshortcuts="Shift+?"
        onClick={() => setAbierto(true)}>Atajos de teclado</Boton>
      <Dialogo abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Atajos de teclado">
        <div className="pc-atajos">
          {GRUPOS.map((grupo) => (
            <section key={grupo.titulo} className="pc-atajos__grupo">
              <h3 className="pc-atajos__titulo">{grupo.titulo}</h3>
              <dl className="pc-atajos__lista">
                {grupo.atajos.map((a) => (
                  <div key={a.texto} className="pc-atajos__fila">
                    <dt className="pc-atajos__texto">{a.texto}</dt>
                    <dd className="pc-atajos__teclas">
                      {a.teclas.map((combo, i) => (
                        <span key={combo.join('+')} className="pc-atajos__combo">
                          {i > 0 && <span className="pc-atajos__o">o</span>}
                          {combo.map((k, j) => (
                            <span key={k} className="pc-atajos__combo">
                              {j > 0 && <span className="pc-atajos__o">luego</span>}
                              <kbd className="pc-kbd">{k}</kbd>
                            </span>
                          ))}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </Dialogo>
    </>
  )
}
