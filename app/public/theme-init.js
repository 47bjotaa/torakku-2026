// Preferencia visual antes de pintar la página; no contiene datos de la cuenta.
try {
  var torakkuTheme = localStorage.getItem('torakku-theme') === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = torakkuTheme;
  var torakkuThemeMeta = document.querySelector('meta[name="theme-color"]');
  if (torakkuThemeMeta) torakkuThemeMeta.content = torakkuTheme === 'light' ? '#f4f6f9' : '#090909';
} catch (error) {
  document.documentElement.dataset.theme = 'dark';
}
