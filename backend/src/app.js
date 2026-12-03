/**
 * Aplicación Express de Lumina (API Backend).
 *
 * Monta CORS, JSON y las rutas por módulo bajo `/api/...`.
 * No arranca el servidor: eso lo hace `server.js`.
 */
import express from 'express';
import cors from 'cors';
import healthRoutes from './routes/health.routes.js';
import casosRoutes from './routes/casos.routes.js';
import accesoRoutes from './routes/acceso.routes.js';
import actividadesRoutes from './routes/actividades.routes.js';
import espaciosRoutes from './routes/espacios.routes.js';
import sesionesRoutes from './routes/sesiones.routes.js';
import participacionRoutes from './routes/participacion.routes.js';
import notificacionesRoutes from './routes/notificaciones.routes.js';
import gruposRoutes from './routes/grupos.routes.js';

const app = express();

app.use(cors());
app.use(express.json({ limit: '4mb' }));

app.get('/', (_req, res) => {
  res.status(200).json({
    name: 'Lumina API',
    message: 'Backend de Lumina disponible.'
  });
});

app.use('/api/health', healthRoutes);
app.use('/api/casos', casosRoutes);
app.use('/api/acceso', accesoRoutes);
app.use('/api/actividades', actividadesRoutes);
app.use('/api/espacios', espaciosRoutes);
app.use('/api/sesiones', sesionesRoutes);
app.use('/api/participacion', participacionRoutes);
app.use('/api/notificaciones', notificacionesRoutes);
app.use('/api/grupos', gruposRoutes);

export default app;
