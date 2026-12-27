/*
 * Bento Grid, adaptado de Magic UI (https://magicui.design/docs/components/bento-grid), licencia MIT:
 * Copyright (c) Magic UI — https://github.com/magicuidesign/magicui/blob/main/LICENSE.md
 * Cambios: sin Radix ni shadcn (enlace nativo), clases con prefijo «tw:» y colores de la marca (variables --pc-*),
 * textos y contraste propios, el modo oscuro sale de los tokens, sin hover obligatorio (el CTA siempre es visible).
 */
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from 'react'
import { cn } from '../cn'

export function BentoGrid({ children, className, ...props }: ComponentPropsWithoutRef<'ul'>) {
  return (
    <ul className={cn('tw:m-0 tw:grid tw:w-full tw:list-none tw:grid-cols-1 tw:gap-4 tw:p-0 tw:md:grid-cols-3 tw:md:auto-rows-[19rem]', className)} {...props}>
      {children}
    </ul>
  )
}

interface BentoCardProps extends Omit<ComponentPropsWithoutRef<'li'>, 'children'> {
  nombre: string
  Icon: ElementType
  descripcion: string
  detalle: string
  precio: string
  accion: ReactNode
  fondo?: ReactNode
  /** «claro»: superficie del tema; «mango» / «pino»: bloques de marca con texto fijo. */
  tono?: 'claro' | 'mango' | 'pino'
}

const TONOS = {
  claro: 'tw:bg-superficie tw:text-tinta tw:border-borde',
  mango: 'tw:bg-mango tw:text-[#12231E] tw:border-transparent',
  pino: 'tw:bg-pino tw:text-[#FFF7E8] tw:border-transparent',
} as const

export function BentoCard({ nombre, Icon, descripcion, detalle, precio, accion, fondo, tono = 'claro', className, ...props }: BentoCardProps) {
  return (
    <li
      className={cn(
        'lp-bento tw:group tw:relative tw:flex tw:min-h-[17rem] tw:flex-col tw:justify-between tw:overflow-hidden tw:rounded-xl tw:border-2 tw:transform-gpu',
        TONOS[tono], className,
      )}
      {...props}
    >
      {fondo && <div className="tw:pointer-events-none tw:absolute tw:inset-0" aria-hidden="true">{fondo}</div>}
      <div className="tw:relative tw:z-10 tw:flex tw:flex-col tw:gap-2 tw:p-6">
        <Icon aria-hidden="true" strokeWidth={1.75} className="tw:h-11 tw:w-11 tw:origin-left tw:transform-gpu tw:transition-transform tw:duration-300 tw:group-hover:scale-90 tw:motion-reduce:transition-none" />
        <h3 className="tw:m-0 tw:font-titulo tw:text-2xl tw:font-bold">{nombre}</h3>
        <p className="tw:m-0 tw:max-w-[34ch] tw:opacity-90">{descripcion}</p>
      </div>
      <div className="lp-bento__pie tw:relative tw:z-10 tw:flex tw:flex-wrap tw:items-end tw:justify-between tw:gap-3 tw:p-6 tw:pt-0">
        <div>
          <p className="tw:m-0 tw:text-sm tw:font-semibold tw:opacity-90">{detalle}</p>
          <p className="tw:m-0 tw:font-titulo tw:text-3xl tw:font-extrabold tw:tabular-nums"><span className="lp-sr">Precio: </span>{precio}</p>
        </div>
        {accion}
      </div>
    </li>
  )
}
