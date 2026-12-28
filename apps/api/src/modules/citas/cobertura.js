// Cobertura de ciudades (informe QA P1-4). La lista sale de CIUDADES_COBERTURA; añadir una ciudad no exige cambiar código.
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { buscarCiudad, listaLegible } from '../../utils/ciudades.js';

/** Nombre oficial de la ciudad si está cubierta (sin distinguir mayúsculas, tildes ni espacios); null si no. */
export const ciudadCubierta = (valor) => buscarCiudad(valor, env.ciudadesCobertura);

/** «Por ahora solo atendemos en Pasto» (o «en Pasto e Ipiales»). */
export const mensajeSinCobertura = () => `Por ahora solo atendemos en ${listaLegible(env.ciudadesCobertura)}`;

/**
 * Devuelve el nombre oficial de la ciudad o lanza 422 CIUDAD_SIN_COBERTURA. Se llama ANTES de crear cualquier
 * cita o pago. `contexto` aclara de qué ciudad se trata cuando no es la de la visita.
 */
export function exigirCobertura(valor, { contexto } = {}) {
  const oficial = ciudadCubierta(valor);
  if (oficial) return oficial;
  const base = mensajeSinCobertura();
  throw AppError.negocio('CIUDAD_SIN_COBERTURA',
    contexto ? `${base}. ${contexto}` : base);
}

/**
 * Ciudad del perfil tal como se guarda: con el nombre oficial si está en la lista («pasto » → «Pasto») y, si no, como la
 * escribió quien la tiene. Una ciudad fuera de la lista NO impide tener cuenta: se avisa y se rechaza al agendar o comprar.
 */
export const ciudadParaGuardar = (valor) => ciudadCubierta(valor) ?? String(valor).trim();
