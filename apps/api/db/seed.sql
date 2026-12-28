-- PETCARE 360° — Datos de ejemplo (desarrollo/demostración)
-- Las contraseñas se cifran con bcrypt vía pgcrypto (compatible con bcryptjs del backend).
-- Credenciales demo:
--   Administrador: admin@petcare360.co      / Admin123*
--   Cliente:       cliente@demo.co          / Cliente123*
--   Personal:      carlos.vet@vetsur.co     / Personal123*  (Médico veterinario, id_personal 1)
--   Personal:      diana.estetica@vetsur.co / Personal123*  (Estilista, id_personal 2)

CREATE EXTENSION IF NOT EXISTS pgcrypto;

BEGIN;

-- Usuarios ------------------------------------------------------
INSERT INTO usuario (tipo_documento, numero_documento, nombres, apellidos, correo,
                     telefono, direccion, ciudad, contrasena_hash, rol, autoriza_datos)
VALUES
 ('CC','1085000001','Admin','PetCare','admin@petcare360.co','3000000000',
  'Cra 1 #1-01','Pasto', crypt('Admin123*',  gen_salt('bf',10)), 'Administrador', TRUE),
 ('CC','1085000002','Laura','Gómez','cliente@demo.co','3010000001',
  'Cll 20 #30-40','Pasto', crypt('Cliente123*', gen_salt('bf',10)), 'Cliente', TRUE),
 -- Cuentas de acceso del personal (rol Personal; se enlazan abajo vía personal.id_usuario).
 ('CC','1085100001','Carlos','Martínez','carlos.vet@vetsur.co','3020000001',
  'Av Panamericana #10-20','Pasto', crypt('Personal123*', gen_salt('bf',10)), 'Personal', TRUE),
 ('CC','1085100002','Diana','Rojas','diana.estetica@vetsur.co','3020000002',
  'Av Panamericana #10-20','Pasto', crypt('Personal123*', gen_salt('bf',10)), 'Personal', TRUE);

-- Empresa y personal -------------------------------------------
INSERT INTO empresa (nit, razon_social, telefono, correo, direccion, ciudad)
VALUES ('900123456-7','Clínica Veterinaria del Sur S.A.S.','6027200000',
        'contacto@vetsur.co','Av Panamericana #10-20','Pasto');

INSERT INTO personal (id_empresa, numero_documento, nombres, apellidos, cargo,
                      tarjeta_profesional, telefono, correo, zona_cobertura, id_usuario)
VALUES
 (1,'1085100001','Carlos','Martínez','Médico veterinario','MV-12345','3020000001',
  'carlos.vet@vetsur.co','Centro', 3),
 (1,'1085100002','Diana','Rojas','Estilista', NULL,'3020000002',
  'diana.estetica@vetsur.co','Norte', 4);

-- Catálogo: servicios ------------------------------------------
INSERT INTO servicio (nombre, categoria, descripcion, duracion_min, precio_base, requiere_veterinario)
VALUES
 ('Consulta general','Salud','Valoración médica a domicilio',40, 60000, TRUE),
 ('Vacunación','Vacunación','Aplicación de vacuna con carné',20, 45000, TRUE),
 ('Baño y peluquería','Estética','Baño, secado y corte',60, 50000, FALSE),
 ('Desparasitación','Salud','Desparasitación interna/externa',20, 35000, TRUE);

-- Catálogo: planes ---------------------------------------------
INSERT INTO plan (nombre, descripcion, precio, vigencia_dias)
VALUES
 ('Plan Básico','1 consulta y 1 baño al mes', 90000, 30),
 ('Plan Integral','Consultas, vacunación y estética trimestral', 330000, 90);
-- Anuales: pago único de 365 días, sin renovación automática. 12 veces el Básico y 4 veces el Integral.
INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, periodo, id_plan_base)
VALUES
 ('Plan Básico Anual','Doce Planes Básicos en un solo pago, válidos 365 días. Sin renovación automática.', 918000, 365, 'Anual', 1),
 ('Plan Integral Anual','Cuatro Planes Integrales en un solo pago, válidos 365 días. Sin renovación automática.', 1122000, 365, 'Anual', 2);

-- Servicios incluidos por plan (N:M) ---------------------------
INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida) VALUES
 (1, 1, 1),  -- Básico: 1 consulta
 (1, 3, 1),  -- Básico: 1 baño
 (2, 1, 3),  -- Integral: 3 consultas
 (2, 2, 2),  -- Integral: 2 vacunaciones
 (2, 3, 3),  -- Integral: 3 baños
 (2, 4, 1),  -- Integral: 1 desparasitación
 (3, 1, 12), -- Básico Anual: 12 consultas
 (3, 3, 12), -- Básico Anual: 12 baños
 (4, 1, 12), -- Integral Anual: 12 consultas
 (4, 2, 8),  -- Integral Anual: 8 vacunaciones
 (4, 3, 12), -- Integral Anual: 12 baños
 (4, 4, 4);  -- Integral Anual: 4 desparasitaciones

-- Mascota del cliente demo -------------------------------------
INSERT INTO mascota (id_usuario, nombre, especie, raza, sexo, fecha_nacimiento, peso_kg, esterilizado)
VALUES (2,'Firulais','Canino','Criollo','M','2021-05-10', 12.5, TRUE);

-- Historial de salud demo de Firulais (id_mascota 1) ----------
-- Citas pasadas Realizadas con su tratamiento. Fechas relativas a "hoy" en Bogotá para
-- que el estado de las vacunas sea siempre el mismo: antirrábica "Por vencer" (refuerzo
-- en 20 días), múltiple "Vencida" (refuerzo hace 10 días). Curva de peso 11.8 → 12.1 → 12.5.
-- Sin id fijos: se puede aplicar sola sobre una base con datos (ver bloque BEGIN…END).
-- BEGIN historial-firulais
WITH c AS (
  INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin,
                    direccion_atencion, estado)
  VALUES (1, 2, 1, (now() AT TIME ZONE 'America/Bogota')::date - 345, '09:00', '09:20',
          'Cll 20 #30-40', 'Realizada')
  RETURNING id_cita
)
INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, medicamentos, dosis,
                         recomendaciones, proximo_control, peso_kg)
SELECT id_cita, 'Vacuna antirrábica', 'Aplicación de vacuna antirrábica anual. Sin reacciones.',
       'Rabisin', '1 ml subcutánea', 'Reposo 24 h; vigilar el sitio de aplicación.',
       (now() AT TIME ZONE 'America/Bogota')::date + 20, 11.8
  FROM c;

WITH c AS (
  INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin,
                    direccion_atencion, estado)
  VALUES (1, 2, 1, (now() AT TIME ZONE 'America/Bogota')::date - 180, '09:00', '09:20',
          'Cll 20 #30-40', 'Realizada')
  RETURNING id_cita
)
INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, medicamentos, dosis,
                         recomendaciones, proximo_control, peso_kg)
SELECT id_cita, 'Vacuna múltiple', 'Refuerzo de vacuna múltiple (moquillo, parvovirus, hepatitis, leptospira).',
       'Nobivac DHPPi+L', '1 ml subcutánea', 'Programar el siguiente refuerzo a tiempo.',
       (now() AT TIME ZONE 'America/Bogota')::date - 10, 12.1
  FROM c;

WITH c AS (
  INSERT INTO cita (id_mascota, id_servicio, id_personal, fecha, hora_inicio, hora_fin,
                    direccion_atencion, estado)
  VALUES (1, 1, 1, (now() AT TIME ZONE 'America/Bogota')::date - 30, '10:00', '10:40',
          'Cll 20 #30-40', 'Realizada')
  RETURNING id_cita
)
INSERT INTO tratamiento (id_cita, tipo_tratamiento, descripcion, medicamentos, dosis,
                         recomendaciones, peso_kg)
SELECT id_cita, 'Consulta de control', 'Chequeo general: buen estado de salud, piel y oídos sanos.',
       'Desparasitante oral (praziquantel + pirantel)', '1 tableta', 'Mantener la dieta y paseos diarios.',
       12.5
  FROM c;
-- END historial-firulais

-- Consentimientos de las cuentas demo (versión vigente de src/modules/consentimientos/versiones.js):
-- sin ellos, cada ingreso de demostración mostraría la pantalla de reaceptación.
INSERT INTO consentimiento (id_usuario, tipo, version, aceptado, origen)
SELECT u.id_usuario, t.tipo, CASE t.tipo WHEN 'datos_mascota' THEN '2026-12-21' ELSE '2026-12-28' END, TRUE, 'registro'
  FROM usuario u CROSS JOIN (VALUES ('terminos'),('datos_personales'),('datos_mascota')) AS t(tipo)
 WHERE u.correo IN ('admin@petcare360.co','cliente@demo.co','carlos.vet@vetsur.co','diana.estetica@vetsur.co');

COMMIT;
