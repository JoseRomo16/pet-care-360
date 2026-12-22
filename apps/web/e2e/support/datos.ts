import { randomBytes } from 'node:crypto'

const unico = () => randomBytes(5).toString('hex')

export interface Propietario {
  nombres: string; apellidos: string; documento: string; celular: string
  direccion: string; ciudad: string; correo: string; contrasena: string
}

/** Datos únicos por llamada: ninguna prueba depende de otra ni de datos previos. */
export function propietarioNuevo(etiqueta = 'e2e'): Propietario {
  const u = unico()
  return {
    nombres: 'Prueba', apellidos: `Auto ${u}`,
    documento: String(Math.floor(1e9 + Math.random() * 9e9)),
    celular: `3${String(Math.floor(1e8 + Math.random() * 9e8))}`,
    direccion: 'Calle 1 # 2-34', ciudad: 'Pasto',
    correo: `${etiqueta}.${u}@e2e.test`, contrasena: 'Prueba2026x',
  }
}

export const nombreMascota = () => `Rocky${unico().slice(0, 5)}`
