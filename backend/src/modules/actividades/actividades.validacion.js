/**
 * Validación y normalización de datos de actividades.
 *
 * Separado del servicio (SRP): aquí solo parsing de fechas, ids y payload
 * de creación; el servicio aplica las reglas de negocio y persistencia.
 */

const MAX_INT_MYSQL = 2147483647;

export const ESTADOS_ACTIVIDAD = Object.freeze({
  PROGRAMADA: 'Programada',
  INICIADA: 'Iniciada',
  CERRADA: 'Cerrada'
});

export function errorActividad(codigo, mensaje, statusCode = 400) {
  return Object.assign(new Error(mensaje), { codigo, statusCode });
}

export function errorValidacion(mensaje) {
  return Object.assign(new TypeError(mensaje), { statusCode: 400 });
}

export function validarId(valor, nombre) {
  if (
    !Number.isSafeInteger(valor) ||
    valor <= 0 ||
    valor > MAX_INT_MYSQL
  ) {
    throw errorValidacion(`${nombre} debe ser un entero positivo válido.`);
  }
}

export function normalizarFecha(valor, nombre) {
  let anio;
  let mes;
  let dia;
  let hora;
  let minuto;
  let segundo;

  if (valor instanceof Date) {
    if (Number.isNaN(valor.getTime())) {
      throw errorValidacion(`${nombre} no es una fecha válida.`);
    }

    anio = valor.getFullYear();
    mes = valor.getMonth() + 1;
    dia = valor.getDate();
    hora = valor.getHours();
    minuto = valor.getMinutes();
    segundo = valor.getSeconds();
  } else if (typeof valor === 'string') {
    const coincidencia = valor.match(
      /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/
    );

    if (!coincidencia) {
      throw errorValidacion(
        `${nombre} debe tener formato YYYY-MM-DDTHH:mm o YYYY-MM-DD HH:mm:ss.`
      );
    }

    [
      ,
      anio,
      mes,
      dia,
      hora,
      minuto,
      segundo
    ] = coincidencia;

    anio = Number(anio);
    mes = Number(mes);
    dia = Number(dia);
    hora = Number(hora);
    minuto = Number(minuto);
    segundo = Number(segundo ?? 0);
  } else {
    throw errorValidacion(`${nombre} debe ser una fecha válida.`);
  }

  if (anio < 1000 || anio > 9999) {
    throw errorValidacion(`${nombre} debe tener un año válido para MySQL.`);
  }

  const fecha = new Date(anio, mes - 1, dia, hora, minuto, segundo);

  if (
    fecha.getFullYear() !== anio ||
    fecha.getMonth() + 1 !== mes ||
    fecha.getDate() !== dia ||
    fecha.getHours() !== hora ||
    fecha.getMinutes() !== minuto ||
    fecha.getSeconds() !== segundo
  ) {
    throw errorValidacion(`${nombre} contiene una fecha u hora inválida.`);
  }

  const completar = (numero) => String(numero).padStart(2, '0');

  return `${anio}-${completar(mes)}-${completar(dia)} ` +
    `${completar(hora)}:${completar(minuto)}:${completar(segundo)}`;
}

export function validarTextoOpcional(valor, nombre, longitudMaxima = null) {
  if (valor == null) {
    return null;
  }

  if (typeof valor !== 'string') {
    throw errorValidacion(`${nombre} debe ser un texto.`);
  }

  const texto = valor.trim();

  if (longitudMaxima && texto.length > longitudMaxima) {
    throw errorValidacion(
      `${nombre} no puede superar ${longitudMaxima} caracteres.`
    );
  }

  return texto || null;
}

export function validarDatosActividad(datos, docenteId) {
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) {
    throw errorValidacion('Los datos de la actividad no son válidos.');
  }

  validarId(docenteId, 'docenteId');
  validarId(datos.casoId, 'casoId');
  validarId(datos.espacioAcademicoId, 'espacioAcademicoId');
  validarId(datos.rubricaId, 'rubricaId');

  const tiempoLimiteSegundos = datos.tiempoLimiteSegundos;
  const intentosPermitidos = datos.intentosPermitidos ?? 1;

  if (
    !Number.isInteger(tiempoLimiteSegundos) ||
    tiempoLimiteSegundos <= 0 ||
    tiempoLimiteSegundos > MAX_INT_MYSQL
  ) {
    throw errorValidacion(
      'El tiempo límite debe ser un entero positivo válido para MySQL.'
    );
  }

  if (
    !Number.isInteger(intentosPermitidos) ||
    intentosPermitidos < 1 ||
    intentosPermitidos > MAX_INT_MYSQL
  ) {
    throw errorValidacion(
      'Los intentos permitidos deben ser un entero mayor o igual a uno.'
    );
  }

  if (
    !Array.isArray(datos.estudiantesIds) ||
    datos.estudiantesIds.length === 0
  ) {
    throw errorValidacion('Debe asociarse al menos un estudiante.');
  }

  datos.estudiantesIds.forEach((id) => validarId(id, 'estudianteId'));

  const estudiantesUnicos = new Set(datos.estudiantesIds);

  if (estudiantesUnicos.size !== datos.estudiantesIds.length) {
    throw errorValidacion('No se permiten estudiantes duplicados.');
  }

  const fechaInicio = normalizarFecha(datos.fechaInicio, 'fechaInicio');
  const fechaFin = normalizarFecha(datos.fechaFin, 'fechaFin');

  if (fechaFin <= fechaInicio) {
    throw errorActividad(
      'FECHAS_INVALIDAS',
      'La fecha de finalización debe ser posterior a la de inicio.'
    );
  }

  return {
    casoId: datos.casoId,
    espacioAcademicoId: datos.espacioAcademicoId,
    docenteId,
    rubricaId: datos.rubricaId,
    fechaInicio,
    fechaFin,
    tiempoLimiteSegundos,
    lugar: validarTextoOpcional(datos.lugar, 'lugar', 255),
    mensajePersonalizado: validarTextoOpcional(
      datos.mensajePersonalizado,
      'mensajePersonalizado'
    ),
    intentosPermitidos,
    estudiantesIds: [...datos.estudiantesIds]
  };
}

export function resolverCodigo(generado) {
  const codigo = generado?.codigo;
  const codigoHash = generado?.codigoHash;

  if (
    typeof codigo !== 'string' ||
    !codigo.trim() ||
    codigo.length > 100 ||
    typeof codigoHash !== 'string' ||
    !codigoHash.trim() ||
    codigoHash.length > 100
  ) {
    throw new TypeError(
      'El generador debe usar crearCodigoAutorizacion() y devolver el código y su hash.'
    );
  }

  return { codigo: codigo.trim(), codigoHash };
}
