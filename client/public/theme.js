// Apply theme before first paint to avoid a flash (external file so the CSP can forbid inline scripts).
(function () {
  var t = localStorage.getItem('eva-theme') || 'system';
  var dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
})();
