// Ponto de entrada. Na web, protege a navegação quando o app roda dentro de um quadro
// isolado (como a prévia), onde o navegador pode recusar mudar o endereço.
if (typeof window !== 'undefined' && typeof history !== 'undefined') {
  for (const k of ['pushState', 'replaceState'] as const) {
    const original = history[k].bind(history);
    history[k] = (...args: Parameters<History['pushState']>) => {
      try {
        original(...args);
      } catch {
        /* endereço não pode mudar aqui; a navegação continua dentro do app */
      }
    };
  }
}
require('expo-router/entry');
