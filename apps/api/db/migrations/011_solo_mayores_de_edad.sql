-- Solo mayores de edad (spec: specs/features/01-auth.md). Se retira «Tarjeta de identidad» (TI):
-- tipo_documento queda limitado a CC, CE y PAS.
-- Idempotente y no destructiva: no reescribe ni borra datos. Si alguna cuenta ya usa 'TI' se ABORTA
-- con un mensaje claro para que quien opera la base la revise (p. ej. confirme la mayoría de edad y
-- corrija el tipo de documento a CC/CE/PAS, o desactive la cuenta) y vuelva a ejecutar la migración.

BEGIN;

DO $$
DECLARE
    n_ti    INTEGER;
    r       RECORD;
BEGIN
    SELECT count(*) INTO n_ti FROM usuario WHERE tipo_documento = 'TI';
    IF n_ti > 0 THEN
        RAISE EXCEPTION 'Migración 011 abortada: % usuario(s) tienen tipo_documento = ''TI'' (tarjeta de identidad, menores de edad). Revísalos y corrígelos manualmente (SELECT id_usuario, correo FROM usuario WHERE tipo_documento = ''TI'') y vuelve a ejecutar.', n_ti;
    END IF;

    -- Quita la restricción CHECK vigente sobre tipo_documento (el nombre lo genera PostgreSQL).
    FOR r IN
        SELECT conname FROM pg_constraint
         WHERE conrelid = 'usuario'::regclass AND contype = 'c'
           AND pg_get_constraintdef(oid) LIKE '%tipo_documento%'
    LOOP
        EXECUTE format('ALTER TABLE usuario DROP CONSTRAINT %I', r.conname);
    END LOOP;

    ALTER TABLE usuario
        ADD CONSTRAINT usuario_tipo_documento_check CHECK (tipo_documento IN ('CC','CE','PAS'));
END $$;

COMMIT;
