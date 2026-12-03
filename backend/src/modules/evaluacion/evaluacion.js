/**
 * Cálculo de nota al cerrar una sesión de simulación.
 * Escala oficial 0–5: proporción de aciertos × NOTA_MAXIMA.
 * Preguntas sin respuesta cuentan como cero.
 */

/** Escala oficial de la rúbrica (máximo = todos los aciertos). */
export const NOTA_MAXIMA = 5;

function redondear(valor) {
  return Math.round((Number(valor) + Number.EPSILON) * 100) / 100;
}

/**
 * Nota al cerrar la sesión, siempre en escala 0–5.
 * 100% de aciertos → 5. Cada pregunta no respondida cuenta como cero.
 */
export function calcularEvaluacion({ preguntas = [], respuestas = [], criterios = [] }) {
  const decisiones = new Set();
  const correctasPorDecision = new Map();

  for (const pregunta of preguntas) {
    const decisionId = Number(pregunta.decisionId);
    decisiones.add(decisionId);
    if (pregunta.opcionCorrectaId == null) continue;
    if (!correctasPorDecision.has(decisionId)) {
      correctasPorDecision.set(decisionId, new Set());
    }
    correctasPorDecision.get(decisionId).add(Number(pregunta.opcionCorrectaId));
  }

  const total = decisiones.size;
  const vistas = new Set();
  let correctas = 0;
  let respondidas = 0;

  for (const respuesta of respuestas) {
    const decisionId = Number(respuesta.decisionId);
    if (!decisiones.has(decisionId) || vistas.has(decisionId)) continue;
    vistas.add(decisionId);
    respondidas += 1;
    if (correctasPorDecision.get(decisionId)?.has(Number(respuesta.opcionId))) {
      correctas += 1;
    }
  }

  const fraccion = total === 0 ? 0 : correctas / total;
  const notaEscala = redondear(NOTA_MAXIMA * fraccion);

  const resultados = criterios.map((criterio) => ({
    criterioId: Number(criterio.criterioId),
    rubricaId: Number(criterio.rubricaId ?? criterio.rubrica_id),
    puntuacion: notaEscala,
    observacion: respondidas === 0
      ? 'Ausencia: no hubo respuestas. Cada pregunta cuenta como cero.'
      : `Aciertos: ${correctas} de ${total}. Nota sobre ${NOTA_MAXIMA}. Las preguntas sin respuesta cuentan como cero.`
  }));

  const resultado = criterios.length === 0
    ? notaEscala
    : redondear(resultados.reduce(
      (suma, criterio, indice) => suma + criterio.puntuacion * (Number(criterios[indice].ponderacion) / 100),
      0
    ));

  let retroalimentacionGeneral;
  if (total === 0) {
    retroalimentacionGeneral = 'El caso no tiene preguntas para evaluar.';
  } else if (respondidas === 0) {
    retroalimentacionGeneral = `Ausencia: 0 de ${total} preguntas. Nota: ${resultado} / ${NOTA_MAXIMA}.`;
  } else if (respondidas < total) {
    retroalimentacionGeneral = `Intento incompleto: ${correctas} aciertos de ${total}. Nota: ${resultado} / ${NOTA_MAXIMA}.`;
  } else {
    retroalimentacionGeneral = `${correctas} aciertos de ${total} preguntas. Nota: ${resultado} / ${NOTA_MAXIMA}.`;
  }

  return {
    resultado,
    retroalimentacionGeneral,
    correctas,
    total,
    respondidas,
    criterios: resultados
  };
}
