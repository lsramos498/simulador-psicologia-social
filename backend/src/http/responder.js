/**
 * Respuesta HTTP uniforme para errores de dominio / validación.
 * Las rutas no deben redefinir este helper.
 *
 * @param {import('express').Response} res
 * @param {Error & { statusCode?: number, codigo?: string, errores?: string[] }} error
 * @param {{ mapaCodigos?: Record<string, number>, typeErrorAs400?: boolean }} [opciones]
 */
export function responder(res, error, opciones = {}) {
  if (opciones.typeErrorAs400 && error instanceof TypeError) {
    return res.status(400).json({ error: error.message });
  }

  let status = Number.isInteger(error?.statusCode) ? error.statusCode : undefined;
  if (status == null && opciones.mapaCodigos && error?.codigo) {
    status = opciones.mapaCodigos[error.codigo];
  }
  if (!Number.isInteger(status)) {
    status = 500;
  }

  if (status >= 500 && opciones.logEtiqueta) {
    console.error(`Error en ${opciones.logEtiqueta}:`, error?.code || error?.message);
  }

  const cuerpo = {
    error: status >= 500
      ? 'Ocurrió un error interno al procesar la solicitud.'
      : error.message
  };

  if (error?.codigo && status < 500) {
    cuerpo.codigo = error.codigo;
  }
  if (Array.isArray(error?.errores)) {
    cuerpo.errores = error.errores;
  }

  return res.status(status).json(cuerpo);
}
