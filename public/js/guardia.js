// Script clásico (no módulo) que corre antes de pintar el panel: sin sesión vigente, vuelve al login.
(function () {
  try {
    var datos = JSON.parse(sessionStorage.getItem('eco.sesion') || 'null');
    var carga = datos && String(datos.token).split('.')[0].replace(/-/g, '+').replace(/_/g, '/');
    if (carga && JSON.parse(atob(carga)).exp > Date.now()) return;
  } catch (e) { /* token dañado: se trata como sin sesión */ }
  sessionStorage.removeItem('eco.sesion');
  location.replace('index.html');
})();
