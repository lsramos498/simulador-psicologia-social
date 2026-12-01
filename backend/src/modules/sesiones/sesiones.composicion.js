/**
 * Composición del módulo de sesiones (wiring de dependencias).
 * Evita que las rutas HTTP sean el único lugar que construye el servicio.
 */

let servicioPorDefecto;

export async function obtenerServicioSesiones() {
  if (!servicioPorDefecto) {
    const { pool } = await import('../../config/database.js');
    const { crearRepositorioSesiones } = await import('./sesiones.repository.js');
    const { crearServicioSesiones } = await import('./sesiones.service.js');
    const { crearRepositorioNotificaciones } = await import(
      '../notificaciones/notificaciones.repository.js'
    );
    const { crearTransporteNotificaciones } = await import(
      '../notificaciones/notificaciones.transporte.js'
    );
    const { crearServicioNotificaciones } = await import(
      '../notificaciones/notificaciones.service.js'
    );
    const repoNotif = crearRepositorioNotificaciones(pool);
    const transporte = await crearTransporteNotificaciones(repoNotif);
    const notificaciones = crearServicioNotificaciones(transporte, repoNotif);
    servicioPorDefecto = crearServicioSesiones(
      crearRepositorioSesiones(pool),
      () => new Date(),
      notificaciones
    );
  }
  return servicioPorDefecto;
}
