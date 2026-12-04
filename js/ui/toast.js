// Aviso breve en pantalla.

let timer = null;

export function showToast(text, ms = 3200) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { toast.hidden = true; }, ms);
}
