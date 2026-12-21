// Crea (o promueve) el primer Administrador en una base sin seed (p. ej. producción).
// No usa credenciales fijas: todo llega por variables de entorno y no se imprime la clave.
//
//   ADMIN_CORREO=admin@midominio.co ADMIN_CONTRASENA='...' ADMIN_NUMERO_DOCUMENTO=123 \
//   ADMIN_NOMBRES=Ana ADMIN_APELLIDOS=Pérez ADMIN_TELEFONO=3000000000 \
//   ADMIN_DIRECCION='Cra 1 #1-01' ADMIN_CIUDAD=Pasto npm run admin:create
//
// La contraseña cumple la misma política que el registro (8–72, letra y número).
import { z } from 'zod';
import { pool, closePool } from '../src/config/db.js';
import { hashPassword } from '../src/utils/password.js';

const schema = z.object({
  ADMIN_CORREO: z.string().email().max(100),
  ADMIN_CONTRASENA: z.string().min(8).max(72).regex(/[A-Za-z]/).regex(/[0-9]/),
  ADMIN_NUMERO_DOCUMENTO: z.string().min(5).max(20),
  ADMIN_TIPO_DOCUMENTO: z.enum(['CC', 'CE', 'TI', 'PAS']).default('CC'),
  ADMIN_NOMBRES: z.string().min(1).max(60),
  ADMIN_APELLIDOS: z.string().min(1).max(60),
  ADMIN_TELEFONO: z.string().min(7).max(15),
  ADMIN_DIRECCION: z.string().min(1).max(150),
  ADMIN_CIUDAD: z.string().min(1).max(60),
});

async function main() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const campos = parsed.error.issues.map((i) => i.path.join('.')).join(', ');
    throw new Error(`Variables ADMIN_* faltantes o inválidas: ${campos}`);
  }
  const a = parsed.data;
  const hash = await hashPassword(a.ADMIN_CONTRASENA);
  const r = await pool.query(
    `INSERT INTO usuario (tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
                          direccion, ciudad, contrasena_hash, rol, autoriza_datos)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'Administrador',TRUE)
     ON CONFLICT (correo) DO UPDATE SET rol = 'Administrador', contrasena_hash = EXCLUDED.contrasena_hash,
       correo_verificado = TRUE, google_sub = NULL
     RETURNING id_usuario, correo, rol`,
    [a.ADMIN_TIPO_DOCUMENTO, a.ADMIN_NUMERO_DOCUMENTO, a.ADMIN_NOMBRES, a.ADMIN_APELLIDOS,
     a.ADMIN_CORREO, a.ADMIN_TELEFONO, a.ADMIN_DIRECCION, a.ADMIN_CIUDAD, hash],
  );
  console.log('[admin] listo:', r.rows[0]);
}

main()
  .catch((err) => {
    console.error('[admin] error:', err.message);
    process.exitCode = 1;
  })
  .finally(closePool);
