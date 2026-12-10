/** Lee un formulario como objeto; omite cadenas vacías (los campos opcionales no viajan). */
export function datosDeFormulario(form: HTMLFormElement): Record<string, string> {
  const out: Record<string, string> = {}
  new FormData(form).forEach((v, k) => { if (typeof v === 'string' && v.trim() !== '') out[k] = v.trim() })
  return out
}
