/**
 * Mapeo MySQL → objetos de dominio del agregado Caso.
 * Separado del repositorio para no concentrar persistencia + traducción en un solo archivo.
 */
import { errorCaso } from './caso.errores.js';
import { repararTextoUtf8 } from '../../utils/textoUtf8.js';

/** MySQL BOOLEAN/TINYINT → boolean JS. */
export function aBooleano(valor) {
  return valor === true || valor === 1;
}

/** DECIMAL mysql2 (texto) → number; null se conserva. */
export function aNumero(valor) {
  return valor == null ? null : Number(valor);
}

/**
 * Traduce errores técnicos de MySQL a errores de dominio.
 * ER_DUP_ENTRY → DUPLICADO 409.
 */
export function traducirMysql(error) {
  if (error?.code !== 'ER_DUP_ENTRY') {
    return error;
  }
  return errorCaso(
    'DUPLICADO',
    'Ya existe un registro con el mismo orden o el mismo nombre.',
    409
  );
}

/**
 * Fila Caso → objeto API (listas vacías; las completa obtenerCompleto).
 */
export function mapCaso(fila) {
  return {
    id: fila.id,
    creadorId: fila.creadorId,
    titulo: repararTextoUtf8(fila.titulo),
    desarrolloSituacional: repararTextoUtf8(fila.desarrolloSituacional),
    contextoHistoria: repararTextoUtf8(fila.contextoHistoria),
    tiempoEstimadoSegundos: Number(fila.tiempoEstimadoSegundos),
    estado: fila.estado,
    fechaCreacion: fila.fechaCreacion,
    fechaActualizacion: fila.fechaActualizacion,
    personajes: [],
    escenas: [],
    rubrica: null
  };
}

/**
 * Ejecuta `... IN (?, ?, ...)`. Lista vacía → [] sin consultar.
 */
export async function consultarPorIds(conexion, ids, sql) {
  if (!ids.length) {
    return [];
  }
  const marcas = ids.map(() => '?').join(', ');
  const [filas] = await conexion.execute(`${sql} (${marcas})`, ids);
  return filas;
}

export { repararTextoUtf8, errorCaso };
