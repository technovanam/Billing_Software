// Backend address for every API call.
// - Production (Firebase): VITE_BACKEND_URL is empty in .env.production, so
//   calls go to the site's own origin; Hosting rewrites them to the `api`
//   Cloud Function.
// - Local development: Frontend/.env sets http://localhost:5000; with no
//   value at all it also falls back to the local Express server.
const configured = import.meta.env?.VITE_BACKEND_URL;
export const BACKEND_URL = String(configured === undefined ? "http://localhost:5000" : configured).replace(/\/+$/, "");

export const backendUrl = (path) => `${BACKEND_URL}${path.startsWith("/") ? path : `/${path}`}`;
