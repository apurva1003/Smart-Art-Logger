// Runs before the first paint so the chosen colours show at once. The choice itself is saved
// with the other settings (and in backups); this copy only avoids a flash when the app opens.
self.applyTheme = name => {
  const root = document.documentElement;
  if (name) { root.dataset.theme = name; try { localStorage.setItem('sm-art-theme', name); } catch { /* not essential */ } }
  document.querySelector('meta[name=theme-color]').content = getComputedStyle(root).getPropertyValue('--bg').trim();
};
{ let saved = null; try { saved = localStorage.getItem('sm-art-theme'); } catch { /* not essential */ } self.applyTheme(saved); }
