/**
 * Persistencia de autorización de actividad (capa de datos).
 *
 * Usado por `requiereActividadAutorizada` (middleware). El middleware no
 * ejecuta SQL: solo inyecta esta función (DIP).
 */

/**
 * Indica si el estudiante está convocado y en estado Autorizado.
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
