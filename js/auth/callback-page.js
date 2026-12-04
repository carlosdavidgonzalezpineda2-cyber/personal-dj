// Lógica de la página /callback: canjea el code y vuelve a donde empezó el login.
import { handleCallback } from './auth.js';
import { userMessage } from '../core/errors.js';

const title = document.getElementById('callback-title');
const text = document.getElementById('callback-text');
const back = document.getElementById('callback-back');

// Saca el code y el state de la barra de direcciones y del historial cuanto antes.
const callbackUrl = window.location.href;
history.replaceState(null, '', window.location.pathname);

try {
  const returnTo = await handleCallback(callbackUrl);
  title.textContent = 'Listo';
  text.textContent = 'Cuenta conectada. Volviendo al DJ…';
  window.location.replace(returnTo);
} catch (error) {
  document.querySelector('.callback__disc')?.classList.add('callback__disc--stopped');
  title.textContent = 'No se pudo conectar Spotify';
  text.textContent = userMessage(error);
  back.hidden = false;
}
