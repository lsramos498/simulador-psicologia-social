/**
 * Composición (wiring) del módulo de actividades.
 *
 * Aquí se construye el servicio real con repositorio, códigos y notificaciones.
 * Las rutas HTTP y `server.js` consumen este módulo; no se arman dependencias
 * dentro de `*.routes.js` (evita acoplar el servidor a la capa HTTP).
 */

let servicioPorDefecto;

/**
 * Devuelve el servicio de actividades (singleton perezoso).
 * @returns {Promise<object>}
 */
export async function obtenerServicioActividades() {
  if (!servicioPorDefecto) {
    const { pool } = await import('../../config/database.js');
    const { crearRepositorioActividades } = await import('./actividades.repository.js');
    const { crearServicioActividades } = await import('./actividades.service.js');
    const { crearCodigoAutorizacion } = await import('../acceso/codigos.js');
    const { crearServicioNotificaciones } = await import(
      '../notificaciones/notificaciones.service.js'
    );
    const { crearRepositorioNotificaciones } = await import(
      '../notificaciones/notificaciones.repository.js'
    );
    const { crearTransporteNotificaciones } = await import(
      '../notificaciones/notificaciones.transporte.js'
    );

    const repoNotif = crearRepositorioNotificaciones(pool);
    const transporte = await crearTransporteNotificaciones(repoNotif);
    const notificaciones = crearServicioNotificaciones(transporte, repoNotif);

    servicioPorDefecto = crearServicioActividades(
      crearRepositorioActividades(pool),
      crearCodigoAutorizacion,
      () => new Date(),
      notificaciones
    );
  }

  return servicioPorDefecto;
}

/**
 * Proxy perezoso compatible con `crearRutasActividades` / controlador.
 * `alIniciar` prepara sesiones vía composición de sesiones (sin importar rutas).
 */
export const servicioActividadesLazy = {
  async crear(datos, docenteId) {
    return (await obtenerServicioActividades()).crear(datos, docenteId);
  },
  async consultarPorId(actividadId) {
    return (await obtenerServicioActividades()).consultarPorId(actividadId);
  },
  async iniciar(actividadId, docenteId) {
    return (await obtenerServicioActividades()).iniciar(actividadId, docenteId);
  },
  async cerrar(actividadId, docenteId) {
    return (await obtenerServicioActividades()).cerrar(actividadId, docenteId);
  },
  async listar(filtro) {
    return (await obtenerServicioActividades()).listar(filtro);
  },
  async listarConvocatorias(actividadId, docenteId, opciones) {
    return (await obtenerServicioActividades()).listarConvocatorias(
      actividadId,
      docenteId,
      opciones
    );
  },
  async agregarEstudiante(actividadId, estudianteId, docenteId) {
    return (await obtenerServicioActividades()).agregarEstudiante(
      actividadId,
      estudianteId,
      docenteId
    );
  },
  async retirarEstudiante(actividadId, estudianteId, docenteId) {
    return (await obtenerServicioActividades()).retirarEstudiante(
      actividadId,
      estudianteId,
      docenteId
    );
  },
  async cerrarVencidas(ahora) {
    return (await obtenerServicioActividades()).cerrarVencidas(ahora);
  },
  async alIniciar(actividadId) {
    const { obtenerServicioSesiones } = await import(
      '../sesiones/sesiones.composicion.js'
    );
    await (await obtenerServicioSesiones()).preparar(actividadId);
  }
};

/**
 * Job de dominio: cierra actividades vencidas.
 * Usado por `server.js` cada minuto.
 * @returns {Promise<number>} cantidad de actividades cerradas
 */
export async function ejecutarCierreAutomaticoActividades() {
  const servicio = await obtenerServicioActividades();
  const cerradas = await servicio.cerrarVencidas();
  return Array.isArray(cerradas) ? cerradas.length : cerradas;
}
