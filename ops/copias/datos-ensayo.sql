-- Filas FICTICIAS para el ensayo local: foto en BYTEA, textos con símbolos difíciles y números salteados en secuencias.
BEGIN;
INSERT INTO usuario_foto (id_usuario, mime, datos)
SELECT 2, 'image/webp', decode(string_agg(md5('foto ficticia ' || i), ''), 'hex') FROM generate_series(1, 3500) i
ON CONFLICT (id_usuario) DO UPDATE SET datos = excluded.datos;
INSERT INTO usuario_foto (id_usuario, mime, datos) VALUES (3, 'image/jpeg', '\xffd8ff005c5c0a0d2e00')
ON CONFLICT (id_usuario) DO UPDATE SET datos = excluded.datos;
INSERT INTO mascota (id_usuario, nombre, especie, raza, sexo, peso_kg) VALUES
  (2, E'Ñandú "Ñoño" \\ O''Higgins', 'Canino', E'dos\nlíneas\ty tabulador', 'M', 8.25),
  (2, E'\\.', 'Felino', NULL, 'H', 3.10),
  (2, 'Michi 🐈', 'Felino', '', 'H', 4.00);
INSERT INTO soporte_solicitud (id_usuario, rol_origen, categoria, asunto, clave_cliente)
SELECT 2, 'Cliente', 'otro', 'Pregunta ficticia ' || i, gen_random_uuid() FROM generate_series(1, 40) i;
INSERT INTO soporte_mensaje (id_solicitud, autor, texto)
SELECT id_solicitud, 'persona', 'COPY public.usuario (correo) FROM stdin; texto de prueba' FROM soporte_solicitud;
SELECT setval('usuario_id_usuario_seq', 987);   -- la secuencia va por delante de las filas
COMMIT;
