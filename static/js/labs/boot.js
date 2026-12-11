/* Rendu des formules (KaTeX) puis démarrage des laboratoires présents dans la page. */
(() => {
  const body = document.querySelector('.nb-body');
  if (body && window.renderMathInElement) {
    renderMathInElement(body, {
      delimiters: [
        { left: '$$', right: '$$', display: true }, { left: '\\[', right: '\\]', display: true },
        { left: '$', right: '$', display: false }, { left: '\\(', right: '\\)', display: false },
      ],
      ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'option'],
      throwOnError: false,
    });
  }
  document.querySelectorAll('.lab[data-lab]').forEach(el => {
    const f = window.ML && ML.labs[el.dataset.lab];
    if (!f) { el.textContent = 'Laboratoire « ' + el.dataset.lab + ' » introuvable.'; return; }
    try { f(el); } catch (e) { console.error(e); el.textContent = 'Le laboratoire interactif n’a pas pu démarrer.'; }
  });
})();
