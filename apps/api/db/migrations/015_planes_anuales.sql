-- 015 · Planes anuales (pago único) y nuevo precio del Plan Integral — no destructiva e idempotente.
--
-- Cómo se protegen las compras ya hechas (no se toca ninguna fila de suscripcion ni de pago):
--   · precio pagado   → pago.valor se guarda al crear el checkout;
--   · vigencia        → suscripcion.fecha_inicio/fecha_fin se guardan al comprar (y la activación
--                       conserva esa duración; ver pagos.service.js);
--   · unidades        → el consumo se deriva de plan_servicio; las cantidades del Básico y del Integral
--                       NO cambian aquí, así que ningún plan vigente cambia su contenido.
-- Por eso el Integral se actualiza en su sitio (solo precio y descripción) y los anuales son planes NUEVOS.
-- Los pagos de planes anuales son únicos: no hay renovación automática en el sistema.
BEGIN;

ALTER TABLE plan ADD COLUMN IF NOT EXISTS periodo VARCHAR(10) NOT NULL DEFAULT 'Periodo'
    CHECK (periodo IN ('Periodo','Anual'));
-- Plan «periodo» del que el anual es la versión de 12 / 4 periodos (NULL en los planes de periodo).
ALTER TABLE plan ADD COLUMN IF NOT EXISTS id_plan_base INTEGER REFERENCES plan(id_plan);

UPDATE plan SET precio = 330000, vigencia_dias = 90
 WHERE nombre = 'Plan Integral' AND precio = 240000;

INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, periodo, id_plan_base)
SELECT 'Plan Básico Anual', 'Doce Planes Básicos en un solo pago, válidos 365 días. Sin renovación automática.',
       918000, 365, 'Anual', b.id_plan
  FROM plan b WHERE b.nombre = 'Plan Básico'
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO plan (nombre, descripcion, precio, vigencia_dias, periodo, id_plan_base)
SELECT 'Plan Integral Anual', 'Cuatro Planes Integrales en un solo pago, válidos 365 días. Sin renovación automática.',
       1122000, 365, 'Anual', b.id_plan
  FROM plan b WHERE b.nombre = 'Plan Integral'
ON CONFLICT (nombre) DO NOTHING;

-- Servicios del anual = servicios del plan base × 12 (Básico) o × 4 (Integral).
INSERT INTO plan_servicio (id_plan, id_servicio, cantidad_incluida)
SELECT a.id_plan, ps.id_servicio, ps.cantidad_incluida * CASE a.nombre WHEN 'Plan Básico Anual' THEN 12 ELSE 4 END
  FROM plan a
  JOIN plan_servicio ps ON ps.id_plan = a.id_plan_base
 WHERE a.nombre IN ('Plan Básico Anual','Plan Integral Anual')
ON CONFLICT (id_plan, id_servicio) DO NOTHING;

COMMIT;
