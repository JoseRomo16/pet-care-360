// Copias de seguridad (ops/copias): conservación, rol de solo lectura, plantilla del repositorio privado y ciclo completo
// copia → cifrado → restauración → comparación. Lo que necesita `age` o las herramientas de PostgreSQL se omite si faltan.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync, readdirSync, existsSync, writeSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import pg from 'pg';
import { env } from '../src/config/env.js';
import { sobrantes } from '../../../ops/copias/retencion.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const ops = path.join(raiz, 'ops/copias');
const leer = (...p) => readFileSync(path.join(raiz, ...p), 'utf8').replace(/\r\n/g, '\n');
const orden = (cmd, args, opciones = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 110_000, ...opciones, env: { ...process.env, ...opciones.env } });
  return { codigo: r.status, salida: `${r.stdout ?? ''}${r.stderr ?? ''}`, stdout: r.stdout };
};
const hay = (programa) => process.platform !== 'win32' && orden('bash', ['-c', `command -v ${programa}`]).codigo === 0;

const faltan = (...programas) => programas.filter((p) => !hay(p));
const sinPg = faltan('pg_dump', 'pg_restore', 'psql');
const sinAge = [...sinPg, ...faltan('age', 'age-keygen')];
// Directo a la salida de errores: Vitest no muestra los console.* de un archivo cuyas pruebas se omiten.
if (sinAge.length) writeSync(2, `[copias] se omiten pruebas: en este equipo falta ${sinAge.join(', ')} (ver ops/copias/instalar-herramientas.sh).\n`);

const temporales = [];
const carpeta = () => { const d = mkdtempSync(path.join(tmpdir(), 'copias-prueba-')); temporales.push(d); return d; };
const sufijo = `${process.pid}`;
const urlDe = (base, usuario, clave) => {
  const u = new URL(env.databaseUrl);
  u.pathname = `/${base}`;
  if (usuario) { u.username = usuario; u.password = clave; }
  return u.toString();
};
const admin = async (...sentencias) => {
  const c = new pg.Client({ connectionString: env.databaseUrl });
  await c.connect();
  try { for (const s of sentencias) await c.query(s); } finally { await c.end(); }
};

afterAll(() => temporales.forEach((d) => rmSync(d, { recursive: true, force: true })));

describe('Qué copias se conservan', () => {
  const dias = (n, hasta = '2027-06-30') => Array.from({ length: n }, (_, i) => {
    const f = new Date(Date.parse(`${hasta}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10);
    return `copia-${f}-082300`;
  });

  it('con 400 días seguidos quedan 30 diarias y 12 mensuales (la del mes en curso ya está entre las diarias)', () => {
    const todas = dias(400);
    const borrar = new Set(sobrantes(todas));
    const quedan = todas.filter((c) => !borrar.has(c)).map((c) => c.slice(6, 16));
    expect(quedan.slice(0, 30)).toEqual(todas.slice(0, 30).map((c) => c.slice(6, 16)));
    expect(quedan.slice(30)).toEqual(['2027-05-31', '2027-04-30', '2027-03-31', '2027-02-28', '2027-01-31',
      '2026-12-31', '2026-11-30', '2026-10-31', '2026-09-30', '2026-08-31', '2026-07-31']);
  });

  it('aplicada cada día durante dos años, siempre quedan doce meses distintos y nunca más de 42', () => {
    let quedan = [];
    for (const c of dias(730).reverse()) {
      quedan.push(c);
      const borrar = new Set(sobrantes(quedan));
      expect(borrar.has(c)).toBe(false);
      quedan = quedan.filter((x) => !borrar.has(x));
      expect(quedan.length).toBeLessThanOrEqual(42);
    }
    expect(new Set(quedan.map((c) => c.slice(6, 13))).size).toBe(12);
  });

  it('si dejan de hacerse copias, no se borra ninguna de las que quedan', () => {
    const borrar = new Set(sobrantes(dias(60, '2020-03-01')));
    expect(sobrantes(dias(60, '2020-03-01').filter((c) => !borrar.has(c)))).toEqual([]);
  });

  it('la copia manual de antes de una migración no la borra otra del mismo día; pasada una semana queda una por día', () => {
    const dia = ['copia-2027-01-02-080000', 'copia-2027-01-02-200000'];
    expect(sobrantes([...dia, 'copia-2027-01-08-080000'])).toEqual([]);
    expect(sobrantes([...dia, 'copia-2027-01-09-080000'])).toEqual(['copia-2027-01-02-080000']);
  });

  it('lo que no tenga nombre de copia no se toca', () => {
    expect(sobrantes([...dias(400), 'v1.0', 'copia-2020-13-45', 'copia-vieja', '']).every((c) => /^copia-\d{4}-\d{2}-\d{2}-\d{6}$/.test(c))).toBe(true);
  });
});

describe('Plantilla del repositorio privado', () => {
  const dir = path.join(ops, 'plantilla-repo-privado/.github/workflows');
  const diaria = leer('ops/copias/plantilla-repo-privado/.github/workflows/copia-diaria.yml');
  const vigilar = leer('ops/copias/plantilla-repo-privado/.github/workflows/vigilar-copias.yml');

  it('no está activa en este repositorio, que es público', () => {
    const activos = readdirSync(path.join(raiz, '.github/workflows'));
    readdirSync(dir).forEach((f) => expect(activos).not.toContain(f));
  });

  it('fija las acciones por su huella, no da permisos por defecto y nunca pide la clave privada', () => {
    for (const yml of [diaria, vigilar]) {
      for (const [, version] of yml.matchAll(/uses: \S+@(\S+)/g)) expect(version).toMatch(/^[0-9a-f]{40}$/);
      expect(yml).toMatch(/^permissions: \{\}$/m);
      expect(yml).not.toMatch(/AGE-SECRET|CLAVE_PRIVADA/);
      expect(yml).not.toMatch(/set -x|write-all/);
    }
  });

  // Ejecuta el bloque `run` de un paso con un `gh` de mentira que anota lo que se le pide.
  const paso = (yml, nombre, gh, entorno = {}) => {
    const desde = yml.indexOf(`- name: ${nombre}`);
    expect(desde).toBeGreaterThan(-1);
    const lineas = yml.slice(yml.indexOf('        run: |\n', desde) + '        run: |\n'.length).split('\n');
    const fin = lineas.findIndex((l) => l && !l.startsWith('          '));
    const d = carpeta();
    mkdirSync(path.join(d, 'bin'));
    writeFileSync(path.join(d, 'bin/gh'), `#!/usr/bin/env bash\necho "$*" >> "$RUNNER_TEMP/gh.log"\n${gh}\n`, { mode: 0o755 });
    writeFileSync(path.join(d, 'paso.sh'), lineas.slice(0, fin < 0 ? undefined : fin).map((l) => l.slice(10)).join('\n'));
    entorno.antes?.(d);
    const r = orden('bash', ['--noprofile', '--norc', '-eo', 'pipefail', path.join(d, 'paso.sh')], {
      cwd: d, env: { PATH: `${path.join(d, 'bin')}:${process.env.PATH}`, RUNNER_TEMP: d, GH_REPO: 'dueno/copias', GITHUB_REPOSITORY_OWNER: 'dueno', ...entorno.env },
    });
    const registro = path.join(d, 'gh.log');
    return { ...r, gh: existsSync(registro) ? readFileSync(registro, 'utf8') : '' };
  };
  const enUnix = it.skipIf(process.platform === 'win32');

  enUnix('se niega si el repositorio no es privado', () => {
    expect(paso(diaria, 'Negarse si', 'echo false').codigo).not.toBe(0);
    expect(paso(diaria, 'Negarse si', 'exit 1').codigo).not.toBe(0);
    expect(paso(diaria, 'Negarse si', 'echo true').codigo).toBe(0);
  });

  enUnix('la copia guardada tiene que quedar igual a la creada', () => {
    const antes = (d) => orden('bash', ['-c', `mkdir "${d}/salida" "${d}/nube"; cd "${d}/salida"; echo cifrado > a.age; sha256sum a.age > a.age.sha256; cp * ../nube/`]);
    const bajar = (extra) => `if [ "$2" = download ]; then mkdir -p "$RUNNER_TEMP/bajada"; cp "$RUNNER_TEMP"/nube/* "$RUNNER_TEMP/bajada/"; ${extra}; fi`;
    expect(paso(diaria, 'Guardarla', bajar(':'), { antes }).codigo).toBe(0);
    const danada = paso(diaria, 'Guardarla', bajar('echo x >> "$RUNNER_TEMP/bajada/a.age"'), { antes });
    expect(danada.codigo).not.toBe(0);
    expect(danada.salida).not.toContain('Guardada y comprobada');
  });

  enUnix('borra solo las copias que sobran, nunca otras versiones', () => {
    const antes = (d) => orden('bash', ['-c', `mkdir "${d}/copias"; cp "${ops}/retencion.mjs" "${d}/copias/"`]);
    const r = paso(diaria, 'Borrar las que sobran', `if [ "$2" = list ]; then printf 'v1.0\\ncopia-2027-01-20-080000\\ncopia-2027-01-02-200000\\ncopia-2027-01-02-080000\\n'; fi`, { antes });
    expect(r.codigo).toBe(0);
    expect(r.gh.match(/release delete/g)).toHaveLength(1);
    expect(r.gh).toContain('release delete copia-2027-01-02-080000 --cleanup-tag --yes');
  });

  enUnix('la señal externa es opcional: sin dirección, o si no responde, advierte y no falla; nunca escribe la dirección', () => {
    const url = 'https://ping.invalid/secreto-ficticio';
    const curl = (codigo) => (d) => writeFileSync(path.join(d, 'bin/curl'), `#!/usr/bin/env bash\nexit ${codigo}\n`, { mode: 0o755 });
    for (const [PING_URL, codigo, advierte] of [['', 0, true], [url, 22, true], [url, 0, false]]) {
      const r = paso(diaria, 'Señal al vigilante', ':', { antes: curl(codigo), env: { PING_URL } });
      expect(r.codigo).toBe(0);
      expect(r.salida.includes('::warning::')).toBe(advierte);
      expect(r.salida).not.toContain('secreto-ficticio');
    }
  });

  enUnix('el vigilante: verde con una copia reciente; rojo y con aviso si es vieja o no hay ninguna', () => {
    const hace = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
    const gh = (fecha) => `if [ "$1 $2" = "release list" ]; then echo "${fecha}"; fi`;
    const bien = paso(vigilar, 'Última copia', gh(hace(20)));
    expect(bien.codigo).toBe(0);
    expect(bien.gh).not.toContain('issue create');
    for (const fecha of [hace(50), '']) {
      const r = paso(vigilar, 'Última copia', gh(fecha));
      expect(r.codigo).not.toBe(0);
      expect(r.gh).toContain('issue create');
    }
  });

  enUnix('preparar-repo-privado.sh arma la carpeta completa y no pisa una existente', () => {
    const d = path.join(carpeta(), 'copias-privadas');
    expect(orden('bash', [path.join(ops, 'preparar-repo-privado.sh'), d]).codigo).toBe(0);
    for (const [, archivo] of diaria.matchAll(/(copias\/[a-z-]+\.(?:sh|mjs))/g)) expect(existsSync(path.join(d, archivo)), archivo).toBe(true);
    expect(existsSync(path.join(d, '.github/workflows/copia-diaria.yml'))).toBe(true);
    expect(orden('bash', [path.join(ops, 'preparar-repo-privado.sh'), d]).codigo).not.toBe(0);
  });
});

describe.skipIf(sinPg.length > 0)('Rol petcare_backup (03_supabase_backup_role.sql)', () => {
  // Mismo SQL con otro nombre de rol: los roles son de todo el servidor y no se deben pisar.
  const rol = `petcare_backup_prueba_${sufijo}`;
  const base = `copias_rol_${sufijo}`;
  const clave = 'clave-ficticia';
  const como = (sql) => orden('psql', [urlDe(base, rol, clave), '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', 'SET default_transaction_read_only = off', '-c', sql]);

  beforeAll(async () => {
    await admin(`CREATE DATABASE ${base}`);
    const url = urlDe(base);
    expect(orden('node', ['scripts/migrate.js'], { cwd: path.join(raiz, 'apps/api'), env: { DATABASE_URL: url } }).codigo).toBe(0);
    expect(orden('node', ['scripts/seed.js'], { cwd: path.join(raiz, 'apps/api'), env: { DATABASE_URL: url } }).codigo).toBe(0);
    const sql = leer('apps/api/db/security/03_supabase_backup_role.sql').replaceAll('petcare_backup', rol);
    const c = new pg.Client({ connectionString: url });
    await c.connect();
    try {
      await c.query(sql);
      const ultimo = [].concat(await c.query(sql)).at(-1).rows[0]; // dos veces: es idempotente
      expect(ultimo).toEqual({ salta_rls: true, superusuario: false, crea_objetos: false, sin_lectura: '0', con_escritura: '0' });
      await c.query(`ALTER ROLE ${rol} PASSWORD '${clave}'`);
      await c.query('CREATE TABLE tabla_futura (id serial PRIMARY KEY); ALTER TABLE tabla_futura ENABLE ROW LEVEL SECURITY');
    } finally { await c.end(); }
  }, 60_000);
  afterAll(async () => { await admin(`DROP DATABASE IF EXISTS ${base} WITH (FORCE)`, `DROP ROLE IF EXISTS ${rol}`); });

  it('no lleva contraseña escrita', () => {
    const sql = leer('apps/api/db/security/03_supabase_backup_role.sql');
    expect(sql.split('\n').filter((l) => !l.startsWith('--')).join('\n')).not.toMatch(/PASSWORD/i);
  });

  it('pg_dump copia todas las tablas con RLS, también las creadas después', () => {
    const r = orden('pg_dump', [urlDe(base, rol, clave), '--schema=public']);
    expect(r.salida).not.toContain('error');
    expect(r.codigo).toBe(0);
    expect(r.stdout).toContain('cliente@demo.co');
    expect(r.stdout).toContain('CREATE TABLE public.tabla_futura');
  });

  it.each([
    ["INSERT INTO empresa (nit) VALUES ('1')"], ["UPDATE usuario SET nombres = 'x'"], ['DELETE FROM tratamiento'], ['TRUNCATE cita CASCADE'],
    ["SELECT nextval('usuario_id_usuario_seq')"], ['CREATE TABLE nueva (id int)'], ['DROP TABLE pago'], ['ALTER TABLE cita DISABLE ROW LEVEL SECURITY'],
    ['INSERT INTO tabla_futura DEFAULT VALUES'],
  ])('no puede: %s (ni quitándose el modo de solo lectura)', (sql) => {
    const r = como(sql);
    expect(r.codigo).not.toBe(0);
    expect(r.salida).toMatch(/permission denied|must be owner/);
  });
});

describe.skipIf(sinAge.length > 0)('Ciclo completo con datos ficticios', () => {
  const origen = `copias_origen_${sufijo}`;
  const destino = `copias_destino_${sufijo}`;
  afterAll(async () => { await admin(`DROP DATABASE IF EXISTS ${origen} WITH (FORCE)`, `DROP DATABASE IF EXISTS ${destino} WITH (FORCE)`); });

  it('copia, cifra, detecta los fallos, restaura, compara y arranca la API', async () => {
    await admin(`CREATE DATABASE ${origen}`);
    for (const s of ['migrate', 'seed']) {
      expect(orden('node', [`scripts/${s}.js`], { cwd: path.join(raiz, 'apps/api'), env: { DATABASE_URL: urlDe(origen) } }).codigo).toBe(0);
    }
    const d = carpeta();
    const r = orden('bash', [path.join(ops, 'ensayo-local.sh')], { env: { ENSAYO_ORIGEN_URL: urlDe(origen), ENSAYO_DESTINO: destino, TMPDIR: d } });
    expect(r.salida).toContain('TODO BIEN');
    expect(r.codigo).toBe(0);
    expect(r.salida).not.toMatch(/@demo\.co|Firulais|AGE-SECRET/); // el registro no enseña datos ni claves
    expect(readdirSync(d)).toEqual([]); // no queda ningún archivo temporal
  }, 120_000);

  const crear = (cambios, d = carpeta()) => ({ d, ...orden('bash', [path.join(ops, 'crear-copia.sh'), path.join(d, 'salida')], { env: { COPIA_CLAVE_PUBLICA: '', COPIA_DATABASE_URL: '', ...cambios } }) });
  const publica = () => /age1[a-z0-9]+/.exec(orden('age-keygen', []).salida)[0];

  it('se niega si le dan la clave privada, ninguna clave o el puerto de transacciones, y no repite lo que recibió', () => {
    const privada = /AGE-SECRET-KEY-\S+/.exec(orden('age-keygen', []).salida)[0];
    const url = 'postgresql://petcare_backup.refsecreta:ClaveSecreta1@servidor.invalid:6543/postgres';
    for (const [cambios, texto] of [
      [{ COPIA_CLAVE_PUBLICA: privada, COPIA_DATABASE_URL: url }, 'clave PRIVADA'],
      [{ COPIA_DATABASE_URL: url }, 'falta COPIA_CLAVE_PUBLICA'],
      [{ COPIA_CLAVE_PUBLICA: publica(), COPIA_DATABASE_URL: url }, '6543'],
      [{ COPIA_CLAVE_PUBLICA: publica(), COPIA_DATABASE_URL: url.replace('6543', '5432') }, 'PGSSLROOTCERT'],
      [{ COPIA_CLAVE_PUBLICA: publica(), COPIA_DATABASE_URL: url.replace('postgresql://', 'postgresql:/') }, 'no tiene la forma'],
    ]) {
      const r = crear(cambios);
      expect(r.codigo).not.toBe(0);
      expect(r.salida).toContain(texto);
      expect(r.salida).not.toMatch(/AGE-SECRET|ClaveSecreta1|refsecreta|servidor\.invalid/);
      expect(existsSync(path.join(r.d, 'salida'))).toBe(false);
    }
  });

  it('si pg_dump se corta a la mitad, falla y no deja nada', () => {
    const d = carpeta();
    mkdirSync(path.join(d, 'bin'));
    const real = orden('bash', ['-c', 'command -v pg_dump']).stdout.trim();
    writeFileSync(path.join(d, 'bin/pg_dump'), `#!/usr/bin/env bash\nif [ "$1" = --version ]; then exec ${real} --version; fi\n${real} "$@" | head -c 9000\nexit 1\n`, { mode: 0o755 });
    const r = crear({ COPIA_CLAVE_PUBLICA: publica(), COPIA_DATABASE_URL: urlDe(origen), PATH: `${path.join(d, 'bin')}:${process.env.PATH}` });
    expect(r.salida).toContain('pg_dump no terminó bien');
    expect(r.codigo).not.toBe(0);
    expect(readdirSync(path.join(r.d, 'salida'))).toEqual([]);
  });
});
