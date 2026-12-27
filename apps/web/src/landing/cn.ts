import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Une clases y resuelve conflictos de Tailwind (patrón de Magic UI). */
export const cn = (...entradas: ClassValue[]) => twMerge(clsx(entradas))
