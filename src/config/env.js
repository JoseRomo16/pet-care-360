import dotenv from 'dotenv';

dotenv.config();

function required(name, fallback = undefined) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Falta la variable de entorno requerida: ${name}`);
  }
  return value;
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required('DATABASE_URL', 'postgres://petcare:petcare@localhost:5432/petcare360'),
  jwtSecret: required('JWT_SECRET', 'dev-secret-no-usar-en-produccion'),
  jwtExpires: process.env.JWT_EXPIRES ?? '1d',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS ?? 10),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  get isProd() {
    return this.nodeEnv === 'production';
  },
};
