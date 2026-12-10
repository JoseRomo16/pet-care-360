// Entrada serverless para Vercel (Node.js runtime).
// Vercel invoca la función como (req, res) de Node, que es exactamente la firma de
// una app Express: se exporta la app tal cual, sin adaptadores. La lógica de los
// módulos no cambia; src/server.js sigue siendo la entrada para ejecución local.
import { createApp } from '../src/app.js';

const app = createApp();

export default app;
