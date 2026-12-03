# Antipatrones — proyecto Lumina (UT6 / UT7)

Documento de evidencia para la sustentación: hallazgos globales y su corrección.

## Política

No se aceptan antipatrones “con justificación” abiertos. Todo hallazgo queda **corregido** o no se reporta como pendiente.

## Hallazgos globales corregidos

| ID | Antipatrón | Dónde estaba | Corrección |
|---|---|---|---|
| AP-GLOB-01 | Acoplamiento servidor → rutas | `server.js` importaba cierre desde `actividades.routes.js` | `actividades.composicion.js` + `server.js` consume el módulo de dominio |
| AP-GLOB-02 | SQL en middleware (rompe DIP) | `autorizar.middleware.js` ejecutaba SQL con `pool` | `acceso.autorizacionConsulta.js`; el middleware solo inyecta la consulta |
| AP-GLOB-03 | Duplicación de `responder()` | Copiado en varias rutas | `backend/src/http/responder.js` compartido |
| AP-GLOB-04 | God Class / archivo sobrecargado (actividades) | Validación + casos de uso juntos | `actividades.validacion.js` + `actividades.service.js` |
| AP-GLOB-05 | God Class / archivo sobrecargado (casos repo) | Mapeo + SQL juntos | `casos.repository.mapeo.js` + `casos.repository.js` |
| AP-GLOB-06 | God Class / archivo sobrecargado (sesiones) | Reglas + casos de uso juntos | `sesiones.reglas.js` + `sesiones.service.js` |
| AP-GLOB-07 | Rutas como composition root cruzado | `participacion.routes` / `actividades.routes` importaban otras `*.routes` | Wiring vía `*.composicion.js` de dominio |

Detalle del módulo de casos: [`backend/src/modules/casos/ANTIPATRONES.md`](../backend/src/modules/casos/ANTIPATRONES.md).

## Estándares y calidad automatizada

- Lint backend: `npm run lint` (oxlint) en CI job `backend`
- Lint + build frontend: CI job `frontend`
- Pruebas unitarias: CI job `backend`
- Integración MySQL: CI job `backend-mysql`
- Postman / Newman: CI job `backend-postman`

## Conclusión

**Antipatrones activos en el repositorio: ninguno.**
