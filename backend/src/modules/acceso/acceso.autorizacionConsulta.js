/**
 * Consultas de autorización de actividad (capa de datos).
 * El middleware HTTP no habla con MySQL directamente.
 */

/**
 * @param {number} actividadId
 * @param {number} estudianteId
 * @returns {Promise<boolean>}
 */
export async function consultarAutorizacionEnBD(actividadId, estudianteId) {
  const { pool } = await import('../../config/database.js');
  const [filas] = await pool.execute(
    `SELECT 1 AS ok
       FROM EstudianteAutorizado
      WHERE actividad_id = ?
        AND estudiante_id = ?
        AND estado = 'Autorizado'
      LIMIT 1`,
    [actividadId, estudianteId]
  );
  return filas.length > 0;
}
