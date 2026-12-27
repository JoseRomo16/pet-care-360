import { Palabras } from '../ui/Movimiento'
import gatoSofa from '../img/gato-sofa.webp'
import perroBano from '../img/perro-bano.webp'

const CAPITULOS = [
  { rotulo: 'Consulta en casa', titulo: 'Sin guacal, sin sala de espera.', texto: 'El médico veterinario llega a tu dirección. Tu mascota se revisa donde ya se siente segura.' },
  { rotulo: 'Baño sin estrés', titulo: 'La peluquería también va.', texto: 'Un estilista hace el baño, el secado y el corte en tu casa, a la hora que elegiste.' },
  { rotulo: 'Seguimiento 360°', titulo: 'Cada visita queda escrita.', texto: 'Hallazgos, medicamento y dosis, peso y próximo control. Lo consultas cuando quieras.' },
]

function Escena({ n }: { n: number }) {
  if (n === 0) return <img src={gatoSofa} width={960} height={640} loading="lazy" alt="Gato dormido sobre el brazo de un sofá amarillo" />
  if (n === 1) return <img src={perroBano} width={800} height={532} loading="lazy" alt="Perro pequeño recibiendo un baño" />
  return (
    <figure className="e-ficha" aria-label="Ejemplo de un registro de visita">
      <figcaption><strong>Firulais</strong><span>Ejemplo de registro</span></figcaption>
      <dl>
        <div><dt>Visita</dt><dd>Consulta de control</dd></div>
        <div><dt>Hallazgo</dt><dd>Buen estado de salud, piel y oídos sanos</dd></div>
        <div><dt>Peso</dt><dd>12,5 kg</dd></div>
        <div><dt>Recomendación</dt><dd>Mantener la dieta y los paseos diarios</dd></div>
      </dl>
    </figure>
  )
}

export function Relato() {
  return (
    <section className="e-relato" id="relato" aria-labelledby="e-h-relato">
      <h2 id="e-h-relato" className="e-titulo e-ancho"><Palabras texto="De tu teléfono a tu sala" /></h2>
      <ol className="e-ancho">
        {CAPITULOS.map((c, i) => (
          <li key={c.rotulo} style={{ top: `${96 + i * 18}px` }}>
            <div className="e-capitulo">
              <p className="e-rotulo">0{i + 1} · {c.rotulo}</p>
              <h3><Palabras texto={c.titulo} /></h3>
              <p>{c.texto}</p>
            </div>
            <div className="e-capitulo__medio"><Escena n={i} /></div>
          </li>
        ))}
      </ol>
    </section>
  )
}
