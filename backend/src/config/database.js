/**
 * Pool de conexiones MySQL (mysql2/promise) para toda la API.
 *
 * Requiere en `.env`: DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD.
 * Opcional: DB_TIMEZONE (por defecto -05:00, Colombia).
 *
 * Los módulos reciben este `pool` por inyección (DIP); las pruebas pueden
 * pasar un pool falso sin tocar este archivo.
 */
import 'dotenv/config';
import mysql from 'mysql2/promise';
import { configurarZonaHorariaMySql } from './configurarZonaHoraria.js';

const requiredVariables = [
  'DB_HOST',
  'DB_PORT',
  'DB_NAME',
  'DB_USER',
  'DB_PASSWORD'
];

const missingVariables = requiredVariables.filter(
  (name) => !process.env[name]?.trim()
);

if (missingVariables.length > 0) {
  throw new Error(
    `Faltan variables en .env: ${missingVariables.join(', ')}`
  );
}

const port = Number(process.env.DB_PORT);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('DB_PORT debe ser un puerto válido.');
}

const databaseTimeZone = process.env.DB_TIMEZONE || '-05:00';

export const pool = configurarZonaHorariaMySql(mysql.createPool({
  host: process.env.DB_HOST,
  port,
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  charset: 'utf8mb4',
  // Alinear Node (America/Bogota) con MySQL para ventanas de actividad/sesión.
  timezone: databaseTimeZone
}), databaseTimeZone);
