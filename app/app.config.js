// Estende o app.json. EXPO_BASE_URL serve para publicar a versão web numa subpasta
// (ex.: GitHub Pages em https://usuario.github.io/aconchego).
module.exports = ({ config }) => ({
  ...config,
  experiments: { ...config.experiments, ...(process.env.EXPO_BASE_URL ? { baseUrl: process.env.EXPO_BASE_URL } : {}) },
});
