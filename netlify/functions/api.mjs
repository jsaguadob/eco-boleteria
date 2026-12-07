// Netlify Function (Node): expone toda la API bajo /api/*.
import { atender } from '../../backend/api/router.mjs';

export default (req) => atender(req);

export const config = { path: '/api/*' };
