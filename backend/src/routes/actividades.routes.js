/**
 * Rutas HTTP de actividades (`/api/actividades`).
 * Traduce request/response; la lógica vive en el servicio de actividades.
 */
import { Router } from 'express';
import { autenticar } from '../modules/acceso/autenticar.middleware.js';
import { requiereRol } from '../modules/acceso/autorizar.middleware.js';
import { ROLES, tieneRol } from '../modules/acceso/autorizacion.js';
import { crearControladorActividades } from '../modules/actividades/actividades.controller.js';
import { servicioActividadesLazy } from '../modules/actividades/actividades.composicion.js';
import { responder } from '../http/responder.js';

/**
 * @param {object} servicio Servicio de actividades (real o lazy).
 * @returns {import('express').Router}
 */
export function crearRutasActividades(servicio) {
  const router = Router();
  const controlador = crearControladorActividades(servicio);
  const docenteOAdmin = [autenticar, requiereRol(ROLES.DOCENTE, ROLES.ADMINISTRADOR)];

  router.get('/', ...docenteOAdmin, async (req, res) => {
    try {
      const data = await servicio.listar({
        docenteId: Number(req.usuario.id),
        todas: tieneRol(req.usuario, ROLES.ADMINISTRADOR)
      });
      return res.status(200).json({ data });
    } catch (error) {
      return responder(res, error);
    }
  });

  router.post('/', autenticar, controlador.crear);
  router.post('/cerrar-vencidas', ...docenteOAdmin, async (req, res) => {
    try {
      const data = await servicio.cerrarVencidas();
      return res.status(200).json({ total: data.length, data });
    } catch (error) {
      return responder(res, error);
    }
  });
  router.get('/:id/convocatorias', ...docenteOAdmin, async (req, res) => {
    try {
      const data = await servicio.listarConvocatorias(
        Number(req.params.id),
        Number(req.usuario.id),
        { esAdmin: tieneRol(req.usuario, ROLES.ADMINISTRADOR) }
      );
      return res.status(200).json({ data });
    } catch (error) {
      return responder(res, error);
    }
  });
  router.post('/:id/estudiantes', ...docenteOAdmin, async (req, res) => {
    try {
      const data = await servicio.agregarEstudiante(
        Number(req.params.id),
        Number(req.body?.estudianteId),
        Number(req.usuario.id)
      );
      return res.status(201).json({ data });
    } catch (error) {
      return responder(res, error);
    }
  });
  router.delete('/:id/estudiantes/:estudianteId', ...docenteOAdmin, async (req, res) => {
    try {
      const data = await servicio.retirarEstudiante(
        Number(req.params.id),
        Number(req.params.estudianteId),
        Number(req.usuario.id)
      );
      return res.status(200).json({ data });
    } catch (error) {
      return responder(res, error);
    }
  });
  router.get('/:id', autenticar, controlador.consultarPorId);
  router.post('/:id/iniciar', autenticar, controlador.iniciar);
  router.post('/:id/cerrar', autenticar, controlador.cerrar);

  return router;
}

export default crearRutasActividades(servicioActividadesLazy);
