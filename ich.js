/* "Wer bin ich auf diesem Gerät?" für Gruppen-Apps, die früher über den Login wussten, wer gerade tippt.
   Ersetzt das alte Cloud-Objekt: Cloud.user() liefert die Wahl (pan, tinkerbell oder leer). Einbau nach gruppe.js:
   <script src="ich.js" data-app="finanzrechner"></script> */
(function () {
  var K = 'ich.' + document.currentScript.dataset.app;
  window.Cloud = {
    user: function () { try { return localStorage.getItem(K) || ''; } catch (e) { return ''; } },
    queuePush: function () {},
    logout: function () { location.reload(); }
  };
  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'ich-wahl') { try { localStorage.setItem(K, e.target.value); } catch (x) {} location.reload(); }
  });
})();
