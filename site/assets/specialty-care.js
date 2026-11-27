(function () {
  'use strict';
  var section = document.getElementById('specialty-care');
  if (!section) return;
  var list = section.querySelector('[data-specialty-tabs]');
  var tabs = Array.from(section.querySelectorAll('[data-specialty-tab]'));
  var panels = Array.from(section.querySelectorAll('[data-specialty-panel]'));
  if (!list || !tabs.length || !panels.length) return;
  var mobile = window.matchMedia('(max-width: 850px)');

  function updateOrientation() { list.setAttribute('aria-orientation', mobile.matches ? 'horizontal' : 'vertical'); }
  function selectTab(tab, moveFocus) {
    var panelId = tab.getAttribute('aria-controls');
    if (!panels.some(function (panel) { return panel.id === panelId; })) return;
    tabs.forEach(function (item) {
      var selected = item === tab;
      item.setAttribute('aria-selected', String(selected));
      item.tabIndex = selected ? 0 : -1;
    });
    panels.forEach(function (panel) { panel.hidden = panel.id !== panelId; });
    if (moveFocus) tab.focus();
  }
  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () { selectTab(tab, false); });
    tab.addEventListener('keydown', function (event) {
      var next;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (index + tabs.length - 1) % tabs.length;
      if (next === undefined) return;
      event.preventDefault();
      selectTab(tabs[next], true);
    });
  });
  updateOrientation();
  mobile.addEventListener('change', updateOrientation);
  selectTab(tabs.find(function (tab) { return tab.getAttribute('aria-selected') === 'true'; }) || tabs[0], false);
}());
