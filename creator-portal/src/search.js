// Small client-side filter for the sidebar links; no framework, no build step.
const input = document.getElementById('search');
if (input) {
  input.addEventListener('input', () => {
    const query = input.value.trim().toLowerCase();
    for (const link of document.querySelectorAll('.nav-link, .outline a')) {
      link.hidden = query.length > 0 && !link.textContent.toLowerCase().includes(query);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && document.activeElement !== input) {
      event.preventDefault();
      input.focus();
    }
  });
}
