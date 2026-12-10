import { createContext, useContext } from 'react'

export const AvisoContext = createContext<(texto: string) => void>(() => {})

/** Muestra una confirmación breve («Cita programada») y la anuncia a lectores de pantalla. */
export const useAviso = () => useContext(AvisoContext)
