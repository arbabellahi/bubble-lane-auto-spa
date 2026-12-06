(() => {
  const excluded = 'script,style,template,noscript,select,textarea,svg,canvas,code,pre,[contenteditable],.money-tag,#results,#photo-dialog,#booking-review-vehicle';
  const currency = /\$(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{2})?/g;

  function formatText(node) {
    const text = node.data;
    if (!text.includes('$') || !node.parentElement || node.parentElement.closest(excluded)) return;
    const fragment = document.createDocumentFragment();
    let end = 0;
    for (const match of text.matchAll(currency)) {
      fragment.append(text.slice(end, match.index));
      const tag = document.createElement('bdi');
      tag.className = 'money-tag';
      const [dollars, cents] = match[0].split('.');
      tag.append(dollars);
      if (cents) {
        const fraction = document.createElement('span');
        fraction.className = 'money-cents';
        fraction.textContent = '.' + cents;
        tag.append(fraction);
      }
      fragment.append(tag);
      end = match.index + match[0].length;
    }
    if (end) {
      fragment.append(text.slice(end));
      node.replaceWith(fragment);
    }
  }

  function format(root) {
    if (!root.isConnected) return;
    if (root.nodeType === Node.TEXT_NODE) { formatText(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(excluded)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const candidates = [];
    while (walker.nextNode()) {
      if (walker.currentNode.data.includes('$')) candidates.push(walker.currentNode);
    }
    candidates.forEach(formatText);
  }

  format(document.body);
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') format(record.target);
      else record.addedNodes.forEach(format);
    }
  });
  observer.observe(document.body, { childList: true, characterData: true, subtree: true });
})();
