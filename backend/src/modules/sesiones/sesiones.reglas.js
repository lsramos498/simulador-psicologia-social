/**
 * Reglas y helpers de dominio de sesiones (mapeo, ventanas, transiciones).
 *
 * Separados del servicio (SRP): mapeo fila→objeto, ingreso a actividad,
 * tiempo agotado y cambios de estado. El servicio orquesta casos de uso.
 */
import { crearErrorHttp } from '../acceso/errores.js';
import { ESTADOS_SESION, MOTIVOS_CIERRE, SesionSimulacion } from './sesion.state.js';

const DIA_MS = 24 * 60 * 60 * 1000;

export function filaASesion(fila) {
  return new SesionSimulacion({
    id: Number(fila.id),
    actividadId: Number(fila.actividadId),
    estudianteId: Number(fila.estudianteId),
    numeroIntento: Number(fila.numeroIntento),
    estado: fila.estado,
    inicio: fila.inicio ?? null,
    fin: fila.fin ?? null,
    segundosConsumidos: Number(fila.segundosConsumidos ?? 0),
    motivoCierre: fila.motivoCierre ?? null
  });
}

export function publica(fila) {
  const base = {
    id: Number(fila.id),
    actividadId: Number(fila.actividadId),
    estudianteId: Number(fila.estudianteId),
    numeroIntento: Number(fila.numeroIntento),
    estado: fila.estado,
    inicio: fila.inicio ?? null,
    fin: fila.fin ?? null,
    segundosConsumidos: Number(fila.segundosConsumidos ?? 0),
    motivoCierre: fila.motivoCierre ?? null
  };
  if (fila.casoId != null) {
    base.casoId = Number(fila.casoId);
  }
  return base;
}

export function ventanaMasUnDia(fila, ahora) {
  return ahora.getTime() >= new Date(fila.fechaFin).getTime() + DIA_MS;
}

export function resumenActividad(actividad, fila) {
  if (!actividad && !fila) return null;
  return {
    id: Number(actividad?.id ?? fila?.actividadId),
    casoId: Number(actividad?.casoId ?? fila?.casoId ?? 0) || null,
    casoTitulo: actividad?.casoTitulo || null,
    estado: actividad?.estado ?? fila?.estadoActividad ?? null,
    fechaInicio: actividad?.fechaInicio ?? fila?.fechaInicio ?? null,
    fechaFin: actividad?.fechaFin ?? fila?.fechaFin ?? null,
    lugar: actividad?.lugar ?? null,
    mensajePersonalizado: actividad?.mensajePersonalizado ?? null
  };
}

export async function asegurarSesionConvocada(repositorio, actividadId, estudianteId, ahora) {
  if (typeof repositorio.consultarAutorizacion !== 'function') {
    throw crearErrorHttp('No hay sesión para esta actividad. El docente debe iniciarla primero.', 404);
  }

  const auth = await repositorio.consultarAutorizacion(actividadId, estudianteId);
  if (!auth || auth.estado !== 'Autorizado') {
    throw crearErrorHttp('No estás autorizado para esta actividad.', 403);
  }

  const actividad =
    typeof repositorio.consultarActividadResumen === 'function'
      ? await repositorio.consultarActividadResumen(actividadId)
      : null;

  if (!actividad) {
    throw crearErrorHttp('La actividad no existe.', 404);
  }
  if (actividad.estado === 'Cerrada') {
    throw crearErrorHttp('La actividad ya está cerrada.', 409);
  }

  const inicioVentana = new Date(actividad.fechaInicio).getTime();
  const finVentana = new Date(actividad.fechaFin).getTime();
  if (ahora.getTime() < inicioVentana || ahora.getTime() > finVentana) {
    throw crearErrorHttp('La actividad está fuera de la ventana de acceso.', 403);
  }

  if (actividad.estado === 'Programada') {
    throw crearErrorHttp(
      'La actividad aún está programada. Espera a que tu docente la inicie.',
      409
    );
  }

  if (typeof repositorio.preparar === 'function') {
    await repositorio.preparar(actividadId);
  }
}

export function tiempoDeSesionAgotado(fila, ahora) {
  if (!fila.inicio || fila.tiempoLimiteSegundos == null) return false;
  const inicio = new Date(fila.inicio).getTime();
  return ahora.getTime() > inicio + Number(fila.tiempoLimiteSegundos) * 1000;
}

export function transicionar(fila, motivo, ahora) {
  if (fila.estado === ESTADOS_SESION.SIN_INICIAR) {
    if (motivo !== MOTIVOS_CIERRE.CIERRE_AUTOMATICO && motivo !== MOTIVOS_CIERRE.CIERRE_DOCENTE) {
      throw crearErrorHttp('La sesión no está en curso.', 409);
    }
    return {
      ...publica(fila),
      estado: ESTADOS_SESION.FINALIZADO,
      inicio: null,
      fin: ahora,
      segundosConsumidos: 0,
      motivoCierre: motivo
    };
  }

  const sesion = filaASesion(fila);
  try {
    sesion.finalizar({ fechaFin: ahora, motivoCierre: motivo });
  } catch (error) {
    throw crearErrorHttp(error.message, 409);
  }
  return sesion.toJSON();
}

export function validarIdentificador(valor, nombre) {
  if (!Number.isSafeInteger(valor) || valor <= 0) {
    throw crearErrorHttp(`${nombre} debe ser un entero positivo.`, 400);
  }
}

export function convertirSesionBD(registro) {
  return new SesionSimulacion({
    id: registro.id,
    actividadId: registro.actividad_id,
    estudianteId: registro.estudiante_id,
    numeroIntento: registro.numeroIntento,
    estado: registro.estado,
    inicio: registro.inicio,
    fin: registro.fin,
    segundosConsumidos: registro.segundosConsumidos,
    motivoCierre: registro.motivoCierre
  });
}
