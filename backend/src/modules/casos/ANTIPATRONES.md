# Revisión de antipatrones — módulo de casos

Responsable: Stefanía Díaz  
Última revisión: 1 de diciembre de 2026  
Alcance: `backend/src/modules/casos/` y `backend/src/routes/casos.routes.js`

## Método

Se revisó el código buscando God Class, código espagueti, duplicación, números mágicos, hard coding, métodos con demasiadas responsabilidades, dependencias innecesarias y código muerto.

## Hallazgos (todos corregidos)

| ID | Antipatrón | Evidencia | Corrección |
|---|---|---|---|
| AP-CASOS-01 | Falta de control de propiedad | Cualquier docente con `CREAR_CASOS` podía editar casos ajenos | `exigirPropietarioOAdmin` en `casos.service.js` + pruebas `CASO_AJENO` |
| AP-CASOS-02 | Literales de estado mágicos | Strings `'Borrador'`, `'Publicado'`, `'Archivado'` sueltos | `ESTADOS_CASO` en validación / `caso.model.js` |
| AP-CASOS-03 | God Class en repositorio | Persistencia + mapeo MySQL en un solo archivo | Mapeo/traducción en `casos.repository.mapeo.js`; el repositorio solo orquesta consultas |
| AP-CASOS-04 | Duplicación de helpers de lectura | Helpers locales confusos | Quedan en el módulo de mapeo, sin duplicar entre capas |
| AP-CASOS-05 | Mensajes hard-coded sin trazabilidad | Errores sin código de dominio | `errorCaso` / `codigo` en respuestas HTTP vía `http/responder.js` |
| AP-CASOS-06 | Código muerto / modelo vacío | `caso.model.js` solo reexportaba | Documenta el dominio y exporta conjuntos de estados editables |

## Antipatrones activos

**Ninguno.**

## Antipatrones no encontrados

- Código espagueti: HTTP → servicio → repositorio permanece separado.
- Dependencias innecesarias: el servicio no depende del middleware HTTP.
- Credenciales en el módulo: no hay secretos en casos.
