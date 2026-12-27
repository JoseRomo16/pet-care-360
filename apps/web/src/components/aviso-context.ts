import { createContext, useContext } from 'react'

export type TipoAviso = 'exito' | 'error' | 'info'

export const AvisoContext = createContext<(texto: string, tipo?: TipoAviso) => void>(() => {})

/**
 * Muestra una confirmación breve («Cita programada») y la anuncia a lectores de pantalla.
 * `tipo` 'error' la deja más tiempo y la anuncia con prioridad (`role="alert"`).
 */
export const useAviso = () => useContext(AvisoContext)
