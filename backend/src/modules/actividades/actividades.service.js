/**
 * Servicio de actividades programadas (Laura Ramos / equipo).
 *
 * RF de programación: crear actividad sobre un caso publicado, convocar
 * estudiantes, iniciar/cerrar, agregar/retirar convocados y cierre automático
 * por fechaFin. Emite notificaciones de convocatoria y cambio de estudiante.
 *
 * Validación de fechas/datos: `actividades.validacion.js`.
 * Persistencia: `actividades.repository.js`.
 */
import { TIPOS_NOTIFICACION } from '../notificaciones/notificaciones.factory.js';
import { ACCIONES_CAMBIO_ESTUDIANTE } from '../notificaciones/notificaciones.strategy.js';
import { urlAccesoEstudiante } from '../../utils/urlAcceso.js';
import {
  ESTADOS_ACTIVIDAD,
  errorActividad,
  validarId,
  normalizarFecha,
  validarDatosActividad,
  resolverCodigo
} from './actividades.validacion.js';

export { ESTADOS_ACTIVIDAD };

/**
 * Fábrica del servicio de actividades.
 * @param {object} repositorio Repositorio con `enTransaccion` y consultas de actividad.
 * @param {Function} crearCodigoAutorizacion Generador de código/hash (módulo acceso).
 * @param {Function} [reloj] Reloj inyectable para pruebas.
 * @param {object|null} [notificaciones] Servicio de notificaciones (opcional).
 * @returns {object}
 */
export function crearServicioActividades(
  repositorio,
  crearCodigoAutorizacion,
  reloj = () => new Date(),
  notificaciones = null
) {
  if (!repositorio || typeof repositorio.enTransaccion !== 'function') {
    throw new TypeError('Se requiere un repositorio de actividades válido.');
  }

  if (
    typeof repositorio.obtenerActividadPorId !== 'function' ||
    typeof repositorio.listarEstudiantesAutorizados !== 'function'
  ) {
    throw new TypeError('El repositorio no tiene las operaciones de consulta requeridas.');
  }

  if (typeof crearCodigoAutorizacion !== 'function') {
    throw new TypeError('Se requiere crearCodigoAutorizacion() del módulo de acceso.');
  }

  if (typeof reloj !== 'function') {
    throw new TypeError('El reloj debe ser una función.');
  }

  if (
    notificaciones != null &&
    typeof notificaciones.enviar !== 'function'
  ) {
    throw new TypeError('Se requiere el servicio de notificaciones.');
  }

  return {
    async crear(datos, docenteId) {
      const actividad = validarDatosActividad(datos, docenteId);

      const fechaCreacion = normalizarFecha(
        reloj(),
        'fechaCreacion'
      );

      const { actividad: creada, convocatorias } = await repositorio.enTransaccion(async (transaccion) => {
        const caso = await transaccion.obtenerCaso(actividad.casoId);

        if (!caso) {
          throw errorActividad(
            'CASO_NO_EXISTE',
            'El caso académico no existe.',
            404
          );
        }

        if (caso.estado !== 'Publicado') {
          throw errorActividad(
            'CASO_NO_PUBLICADO',
            'Solo se pueden programar casos publicados.',
            409
          );
        }

        if (
          actividad.tiempoLimiteSegundos >
          Number(caso.tiempoEstimadoSegundos)
        ) {
          throw errorActividad(
            'TIEMPO_SUPERA_CASO',
            'El tiempo límite no puede superar el tiempo estimado del caso.'
          );
        }

        const espacio = await transaccion.obtenerEspacioAcademico(
          actividad.espacioAcademicoId
        );

        if (!espacio) {
          throw errorActividad(
            'ESPACIO_NO_EXISTE',
            'El espacio académico no existe.',
            404
          );
        }

        if (Number(espacio.activo) !== 1) {
          throw errorActividad(
            'ESPACIO_INACTIVO',
            'El espacio académico no está activo.',
            409
          );
        }

        const docente = await transaccion.obtenerDocente(
          actividad.docenteId
        );

        if (!docente) {
          throw errorActividad(
            'DOCENTE_NO_EXISTE',
            'El docente no existe.',
            404
          );
        }

        const docenteCorreo = typeof docente.correo === 'string'
          ? docente.correo.trim()
          : '';
        const docenteNombre = [docente.nombres, docente.apellidos]
          .filter((parte) => typeof parte === 'string' && parte.trim())
          .map((parte) => parte.trim())
          .join(' ');

        if (Number(docente.activo) !== 1) {
          throw errorActividad(
            'DOCENTE_INACTIVO',
            'La cuenta del docente no está activa.',
            403
          );
        }

        if (Number(docente.esDocente) !== 1) {
          throw errorActividad(
            'USUARIO_NO_ES_DOCENTE',
            'El usuario no tiene rol Docente ni Administrador.',
            403
          );
        }

        const rubrica = await transaccion.obtenerRubrica(
          actividad.rubricaId,
          actividad.casoId
        );

        if (!rubrica) {
          throw errorActividad(
            'RUBRICA_NO_CORRESPONDE',
            'La rúbrica no existe o no pertenece al caso seleccionado.',
            409
          );
        }

        if (Number(rubrica.activa) !== 1) {
          throw errorActividad(
            'RUBRICA_INACTIVA',
            'La rúbrica seleccionada no está activa.',
            409
          );
        }

        const estudiantes = await transaccion.obtenerEstudiantes(
          actividad.estudiantesIds
        );

        if (estudiantes.length !== actividad.estudiantesIds.length) {
          throw errorActividad(
            'ESTUDIANTE_NO_EXISTE',
            'Uno o más estudiantes no existen.',
            404
          );
        }

        const estudiantesPorId = new Map(
          estudiantes.map((estudiante) => [
            Number(estudiante.id),
            estudiante
          ])
        );

        for (const estudianteId of actividad.estudiantesIds) {
          const estudiante = estudiantesPorId.get(estudianteId);

          if (Number(estudiante.activo) !== 1) {
            throw errorActividad(
              'ESTUDIANTE_INACTIVO',
              `El estudiante ${estudianteId} no está activo.`,
              403
            );
          }

          if (Number(estudiante.esEstudiante) !== 1) {
            throw errorActividad(
              'USUARIO_NO_ES_ESTUDIANTE',
              `El usuario ${estudianteId} no tiene el rol Estudiante.`,
              403
            );
          }
        }

        const actividadId = await transaccion.insertarActividad({
          ...actividad,
          fechaCreacion
        });

        const autorizaciones = [];
        const convocatorias = [];
        const codigosUtilizados = new Set();

        for (const estudianteId of actividad.estudiantesIds) {
          const { codigo, codigoHash } = resolverCodigo(crearCodigoAutorizacion());
          const estudiante = estudiantesPorId.get(estudianteId);

          if (codigosUtilizados.has(codigo) || codigosUtilizados.has(codigoHash)) {
            throw errorActividad(
              'CODIGO_DUPLICADO',
              'Se generaron códigos de autorización repetidos.',
              409
            );
          }

          codigosUtilizados.add(codigo);
          codigosUtilizados.add(codigoHash);

          if (
            notificaciones &&
            (typeof estudiante.correo !== 'string' || !estudiante.correo.trim())
          ) {
            throw errorActividad(
              'ESTUDIANTE_SIN_CORREO',
              `El estudiante ${estudianteId} no tiene correo institucional.`,
              422
            );
          }

          let autorizacionId;

          try {
            autorizacionId = await transaccion.insertarEstudianteAutorizado({
              actividadId,
              estudianteId,
              codigoAutorizacion: codigoHash,
              fechaAutorizacion: fechaCreacion
            });
          } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
              throw errorActividad(
                'CODIGO_DUPLICADO',
                'No se pudo registrar el código porque ya existe.',
                409
              );
            }

            throw error;
          }

          autorizaciones.push({
            id: autorizacionId,
            estudianteId,
            codigoAutorizacion: codigo
          });

          if (notificaciones) {
            convocatorias.push({
              actividadId,
              estudianteId,
              destinatario: estudiante.correo.trim(),
              caso: {
                titulo: caso.titulo,
                desarrolloSituacional: caso.desarrolloSituacional ?? '',
                contextoHistoria: caso.contextoHistoria ?? ''
              },
              mensajePersonalizado: actividad.mensajePersonalizado,
              urlAcceso: urlAccesoEstudiante({ correo: estudiante.correo }),
              codigoAutorizacion: codigo,
              // From = Lumina (SMTP_FROM). Reply-To = correo institucional del docente.
              docenteCorreo: docenteCorreo || undefined,
              docenteNombre: docenteNombre || undefined
            });
          }
        }

        return {
          actividad: {
            id: actividadId,
            ...actividad,
            estado: ESTADOS_ACTIVIDAD.PROGRAMADA,
            fechaCreacion,
            estudiantesAutorizados: autorizaciones
          },
          convocatorias
        };
      });

      const notificacionesEnviadas = [];
      if (notificaciones) {
        for (const convocatoria of convocatorias) {
          try {
            const envio = await notificaciones.enviar(
              TIPOS_NOTIFICACION.CONVOCATORIA,
              convocatoria
            );
            notificacionesEnviadas.push({
              estudianteId: convocatoria.estudianteId,
              destinatario: envio.destinatario,
              estado: envio.estado,
              canal: envio.canal,
              previewUrl: envio.previewUrl || null
            });
          } catch (error) {
            notificacionesEnviadas.push({
              estudianteId: convocatoria.estudianteId,
              destinatario: convocatoria.destinatario,
              estado: 'Fallida',
              canal: null,
              error: error?.message || String(error)
            });
          }
        }
      }

      return {
        ...creada,
        notificaciones: notificacionesEnviadas
      };
    },

    async iniciar(actividadId, docenteId) {
      if (
        typeof repositorio.listarVencidasParaCierre === 'function' ||
        typeof repositorio.cerrarActividadesVencidas === 'function'
      ) {
        await this.cerrarVencidas();
      }
      return cambiarEstadoActividad(
        repositorio,
        actividadId,
        docenteId,
        ESTADOS_ACTIVIDAD.INICIADA
      );
    },

    async cerrar(actividadId, docenteId) {
      return cambiarEstadoActividad(
        repositorio,
        actividadId,
        docenteId,
        ESTADOS_ACTIVIDAD.CERRADA
      );
    },

    /**
     * Cierra las actividades cuya fechaFin superó las 24 horas.
     * Con listarVencidasParaCierre() devuelve la lista de actividades cerradas;
     * si el repositorio solo ofrece cerrarActividadesVencidas() devuelve la
     * cantidad de actividades cerradas.
     */
    async cerrarVencidas(ahora = reloj()) {
      if (typeof repositorio.listarVencidasParaCierre !== 'function') {
        if (typeof repositorio.cerrarActividadesVencidas !== 'function') {
          throw new TypeError(
            'El repositorio no puede cerrar actividades vencidas.'
          );
        }

        return repositorio.cerrarActividadesVencidas(
          normalizarFecha(ahora, 'fechaActual')
        );
      }

      const marca = ahora instanceof Date ? ahora : new Date(ahora);
      const vencidas = await repositorio.listarVencidasParaCierre(marca);
      const cerradas = [];

      for (const actividad of vencidas) {
        const filas = await repositorio.actualizarEstado(
          actividad.id,
          ESTADOS_ACTIVIDAD.CERRADA,
          actividad.estado
        );
        if (filas) {
          cerradas.push({
            id: Number(actividad.id),
            estado: ESTADOS_ACTIVIDAD.CERRADA,
            fechaFin: actividad.fechaFin
          });
        }
      }

      return cerradas;
    },

    async agregarEstudiante(actividadId, estudianteId, docenteId) {
      validarId(actividadId, 'actividadId');
      validarId(estudianteId, 'estudianteId');
      validarId(docenteId, 'docenteId');

      const fecha = normalizarFecha(reloj(), 'fechaAutorizacion');
      const { autorizacion, notificacion } = await repositorio.enTransaccion(async (tx) => {
        const actividad = await exigirActividadEditable(repositorio, actividadId, docenteId);
        const estudiantes = await tx.obtenerEstudiantes([estudianteId]);
        const estudiante = estudiantes[0];
        const docente = await tx.obtenerDocente(docenteId);
        const docenteCorreo = typeof docente?.correo === 'string' ? docente.correo.trim() : '';
        const docenteNombre = [docente?.nombres, docente?.apellidos]
          .filter((parte) => typeof parte === 'string' && parte.trim())
          .map((parte) => parte.trim())
          .join(' ');

        if (!estudiante) {
          throw errorActividad(
            'ESTUDIANTE_NO_EXISTE',
            'El estudiante no existe.',
            404
          );
        }
        if (Number(estudiante.activo) !== 1) {
          throw errorActividad(
            'ESTUDIANTE_INACTIVO',
            'El estudiante no está activo.',
            403
          );
        }
        if (Number(estudiante.esEstudiante) !== 1) {
          throw errorActividad(
            'USUARIO_NO_ES_ESTUDIANTE',
            'El usuario no tiene el rol Estudiante.',
            403
          );
        }
        if (notificaciones && (typeof estudiante.correo !== 'string' || !estudiante.correo.trim())) {
          throw errorActividad(
            'ESTUDIANTE_SIN_CORREO',
            'El estudiante no tiene correo institucional.',
            422
          );
        }

        const actual = await tx.obtenerAutorizacion(actividadId, estudianteId, true);
        if (actual?.estado === 'Autorizado') {
          throw errorActividad(
            'ESTUDIANTE_YA_AUTORIZADO',
            'El estudiante ya está autorizado en esta actividad.',
            409
          );
        }

        const { codigo, codigoHash } = resolverCodigo(crearCodigoAutorizacion());
        let autorizacionId = actual?.id ?? null;

        if (actual) {
          await tx.reactivarAutorizacion({
            actividadId,
            estudianteId,
            codigoAutorizacion: codigoHash,
            fechaAutorizacion: fecha
          });
        } else {
          try {
            autorizacionId = await tx.insertarEstudianteAutorizado({
              actividadId,
              estudianteId,
              codigoAutorizacion: codigoHash,
              fechaAutorizacion: fecha
            });
          } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
              throw errorActividad(
                'CODIGO_DUPLICADO',
                'No se pudo registrar el código porque ya existe.',
                409
              );
            }
            throw error;
          }
        }

        if (typeof tx.upsertAsistencia === 'function') {
          await tx.upsertAsistencia(actividadId, estudianteId, 'Convocado', fecha);
        }

        return {
          autorizacion: {
            id: autorizacionId,
            estudianteId,
            codigoAutorizacion: codigo,
            estado: 'Autorizado'
          },
          notificacion: notificaciones
            ? {
              actividadId,
              estudianteId,
              destinatario: estudiante.correo.trim(),
              casoTitulo: actividad.casoTitulo || `Caso ${actividad.casoId}`,
              accion: ACCIONES_CAMBIO_ESTUDIANTE.AGREGADO,
              codigoAutorizacion: codigo,
              urlAcceso: urlAccesoEstudiante({ correo: estudiante.correo }),
              docenteCorreo: docenteCorreo || undefined,
              docenteNombre: docenteNombre || undefined
            }
            : null
        };
      });

      if (notificacion) {
        await notificaciones.enviar(TIPOS_NOTIFICACION.CAMBIO_ESTUDIANTE, notificacion);
      }

      return autorizacion;
    },

    async retirarEstudiante(actividadId, estudianteId, docenteId) {
      validarId(actividadId, 'actividadId');
      validarId(estudianteId, 'estudianteId');
      validarId(docenteId, 'docenteId');

      const fecha = normalizarFecha(reloj(), 'fechaRegistro');
      const { autorizacion, notificacion } = await repositorio.enTransaccion(async (tx) => {
        const actividad = await exigirActividadEditable(repositorio, actividadId, docenteId);
        const docente = await tx.obtenerDocente(docenteId);
        const docenteCorreo = typeof docente?.correo === 'string' ? docente.correo.trim() : '';
        const docenteNombre = [docente?.nombres, docente?.apellidos]
          .filter((parte) => typeof parte === 'string' && parte.trim())
          .map((parte) => parte.trim())
          .join(' ');
        const actual = await tx.obtenerAutorizacion(actividadId, estudianteId, true);

        if (!actual) {
          throw errorActividad(
            'ESTUDIANTE_NO_AUTORIZADO',
            'El estudiante no pertenece a esta actividad.',
            404
          );
        }
        if (actual.estado === 'Retirado') {
          throw errorActividad(
            'ESTUDIANTE_YA_RETIRADO',
            'El estudiante ya fue retirado de esta actividad.',
            409
          );
        }

        const filas = await tx.actualizarEstadoAutorizacion(
          actividadId,
          estudianteId,
          'Retirado'
        );
        if (!filas) {
          throw errorActividad(
            'ESTUDIANTE_NO_AUTORIZADO',
            'No se pudo retirar al estudiante.',
            409
          );
        }

        if (typeof tx.upsertAsistencia === 'function') {
          await tx.upsertAsistencia(actividadId, estudianteId, 'Retirado', fecha);
        }

        const estudiantes = await tx.obtenerEstudiantes([estudianteId]);
        const estudiante = estudiantes[0];

        return {
          autorizacion: {
            id: actual.id,
            estudianteId,
            estado: 'Retirado'
          },
          notificacion: notificaciones && estudiante?.correo
            ? {
              actividadId,
              estudianteId,
              destinatario: String(estudiante.correo).trim(),
              casoTitulo: actividad.casoTitulo || `Caso ${actividad.casoId}`,
              accion: ACCIONES_CAMBIO_ESTUDIANTE.RETIRADO,
              docenteCorreo: docenteCorreo || undefined,
              docenteNombre: docenteNombre || undefined
            }
            : null
        };
      });

      if (notificacion) {
        await notificaciones.enviar(TIPOS_NOTIFICACION.CAMBIO_ESTUDIANTE, notificacion);
      }

      return autorizacion;
    },

    async consultarPorId(actividadId) {
      validarId(actividadId, 'actividadId');

      const actividad = await repositorio.obtenerActividadPorId(
        actividadId
      );

      if (!actividad) {
        throw errorActividad(
          'ACTIVIDAD_NO_EXISTE',
          'La actividad programada no existe.',
          404
        );
      }

      const estudiantesAutorizados =
        await repositorio.listarEstudiantesAutorizados(actividadId);

      return {
        ...actividad,
        estudiantesAutorizados
      };
    },

    async listar({ docenteId, todas = false } = {}) {
      let filas;
      if (todas) {
        filas = await repositorio.listarTodas();
      } else {
        validarId(docenteId, 'docenteId');
        filas = await repositorio.listarPorDocente(docenteId);
      }
      const ids = filas.map((a) => a.id);
      const autorizados =
        typeof repositorio.listarEstudiantesAutorizadosDeActividades === 'function'
          ? await repositorio.listarEstudiantesAutorizadosDeActividades(ids)
          : [];
      const porActividad = new Map();
      for (const fila of autorizados) {
        const lista = porActividad.get(fila.actividadId) || [];
        lista.push(fila);
        porActividad.set(fila.actividadId, lista);
      }
      return filas.map((a) => ({
        ...a,
        estudiantesAutorizados: porActividad.get(a.id) || []
      }));
    },

    async listarConvocatorias(actividadId, docenteId, { esAdmin = false } = {}) {
      validarId(actividadId, 'actividadId');
      validarId(docenteId, 'docenteId');
      const actividad = await repositorio.obtenerActividadPorId(actividadId);
      if (!actividad) {
        throw errorActividad(
          'ACTIVIDAD_NO_EXISTE',
          'La actividad programada no existe.',
          404
        );
      }
      if (!esAdmin && Number(actividad.docenteId) !== docenteId) {
        throw errorActividad(
          'ACTIVIDAD_AJENA',
          'No tiene autorización para consultar esta actividad.',
          403
        );
      }
      return repositorio.listarConvocatorias(actividadId);
    }
  };
}

async function exigirActividadEditable(repositorio, actividadId, docenteId) {
  const actividad = await repositorio.obtenerActividadPorId(actividadId);
  if (!actividad) {
    throw errorActividad(
      'ACTIVIDAD_NO_EXISTE',
      'La actividad programada no existe.',
      404
    );
  }
  if (Number(actividad.docenteId) !== Number(docenteId)) {
    throw errorActividad(
      'ACTIVIDAD_AJENA',
      'No tiene autorización para modificar esta actividad.',
      403
    );
  }
  if (actividad.estado === ESTADOS_ACTIVIDAD.CERRADA) {
    throw errorActividad(
      'ACTIVIDAD_CERRADA',
      'No se pueden modificar estudiantes de una actividad cerrada.',
      409
    );
  }
  return actividad;
}

async function cambiarEstadoActividad(
  repositorio,
  actividadId,
  docenteId,
  estado
) {
  validarId(actividadId, 'actividadId');
  validarId(docenteId, 'docenteId');

  if (typeof repositorio.actualizarEstado !== 'function') {
    throw new TypeError(
      'El repositorio no puede actualizar el estado de la actividad.'
    );
  }

  const actividad = await repositorio.obtenerActividadPorId(actividadId);

  if (!actividad) {
    throw errorActividad(
      'ACTIVIDAD_NO_EXISTE',
      'La actividad programada no existe.',
      404
    );
  }

  if (Number(actividad.docenteId) !== docenteId) {
    throw errorActividad(
      'ACTIVIDAD_AJENA',
      'No tiene autorización para modificar esta actividad.',
      403
    );
  }

  const transicionesPermitidas = {
    [ESTADOS_ACTIVIDAD.PROGRAMADA]: ESTADOS_ACTIVIDAD.INICIADA,
    [ESTADOS_ACTIVIDAD.INICIADA]: ESTADOS_ACTIVIDAD.CERRADA
  };

  const estadoEsperado = transicionesPermitidas[actividad.estado];

  if (estadoEsperado !== estado) {
    throw errorActividad(
      'TRANSICION_INVALIDA',
      `No se puede cambiar una actividad de ${actividad.estado} a ${estado}.`,
      409
    );
  }

  const filas = await repositorio.actualizarEstado(
    actividadId,
    estado,
    actividad.estado
  );

  if (!filas) {
    throw errorActividad(
      'ESTADO_MODIFICADO_CONCURRENTEMENTE',
      'La actividad cambió de estado durante la operación. Actualice la información e inténtelo de nuevo.',
      409
    );
  }

  return { ...actividad, estado };
}
