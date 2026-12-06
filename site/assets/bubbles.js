(function () {
  'use strict';

  function startBubbles() {
    var hosts = Array.from(document.querySelectorAll('.bubble-surface'));
    if (!hosts.length) return;

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var phone = window.matchMedia('(max-width: 640px)');
    var pageActive = true;
    var surfaces = [];

    // x%, y%, diameter, opacity, seconds, horizontal drift, upward travel.
    // Bright soap bubbles move through the background; all content sits above them.
    // A smaller phone layout keeps several bubbles near the opening copy.
    var layouts = {
      hero: {
        desktop: [
          [4, 38, 92, .94, 14, 14, -210],
          [95.5, 37, 118, .96, 18, -16, -260],
          [47.5, 55, 86, .90, 15, -10, -230],
          [3.5, 84, 118, .92, 17, 20, -260],
          [97, 81, 76, .94, 13, -14, -200],
          [29, 95, 58, .90, 15, 18, -220],
          [47, 94, 42, .98, 11, 14, -180],
          [84, 97, 34, .96, 12, -8, -190]
        ],
        phone: [
          [92, 27, 76, .96, 15, -9, -175],
          [7, 38, 62, .92, 14, 10, -180],
          [94, 49, 42, .98, 12, -8, -150],
          [6, 73, 70, .90, 16, 12, -210],
          [93, 95, 48, .94, 13, -10, -170]
        ]
      },
      edge: {
        desktop: [
          [4, 25, 100, .92, 16, 14, -240],
          [96, 46, 120, .86, 18, -18, -260],
          [49, 68, 58, .90, 14, 12, -200],
          [4, 92, 58, .94, 13, 14, -210],
          [96, 94, 42, .96, 12, -10, -170]
        ],
        phone: [
          [7, 22, 56, .94, 13, 10, -160],
          [94, 46, 74, .90, 16, -12, -200],
          [5, 88, 46, .96, 12, 10, -150]
        ]
      },
      strip: {
        desktop: [
          [5, 75, 104, .90, 16, 14, -210],
          [97, 88, 88, .92, 15, -14, -190],
          [48, 62, 54, .90, 13, 12, -170],
          [90, 36, 34, .96, 11, -8, -140]
        ],
        phone: [
          [93, 34, 66, .94, 14, -10, -170],
          [6, 85, 54, .92, 13, 10, -160],
          [91, 95, 30, .98, 11, -8, -130]
        ]
      }
    };

    function updateMotion() {
      var canMove = pageActive && !document.hidden && !reduced.matches &&
        !document.body.classList.contains('motion-paused');
      surfaces.forEach(function (surface) {
        var value = String(canMove && surface.visible);
        if (surface.layer.getAttribute('data-bubbles-running') !== value) {
          surface.layer.setAttribute('data-bubbles-running', value);
        }
      });
    }

    function drawBubbles(surface) {
      var layout = layouts[surface.variant][phone.matches ? 'phone' : 'desktop'];
      var fragment = document.createDocumentFragment();
      layout.forEach(function (bubble, index) {
        var position = document.createElement('span');
        var sphere = document.createElement('span');
        position.className = 'lane-bubble';
        sphere.className = 'lane-bubble__sphere';
        position.style.setProperty('--bubble-x', bubble[0] + '%');
        position.style.setProperty('--bubble-y', bubble[1] + '%');
        position.style.setProperty('--bubble-size', bubble[2] + 'px');
        position.style.setProperty('--bubble-opacity', bubble[3]);
        position.style.setProperty('--bubble-duration', bubble[4] + 's');
        position.style.setProperty('--bubble-sway', bubble[5] + 'px');
        position.style.setProperty('--bubble-rise', bubble[6] + 'px');
        position.style.setProperty('--bubble-delay', (-3.7 * (index + 1)) + 's');
        position.appendChild(sphere);
        fragment.appendChild(position);
      });
      surface.layer.replaceChildren(fragment);
    }

    var observer = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var surface = surfaces.find(function (item) { return item.host === entry.target; });
        if (surface) surface.visible = entry.isIntersecting;
      });
      updateMotion();
    }, { rootMargin: '0px', threshold: 0 }) : null;

    hosts.forEach(function (host) {
      if (host.querySelector(':scope > .bubble-field')) return;
      var variant = host.getAttribute('data-bubble-variant');
      if (!Object.prototype.hasOwnProperty.call(layouts, variant)) {
        variant = host.matches('.services, #services') ? 'edge' :
          host.matches('.hero, .story-stage, #hero') ? 'hero' : 'strip';
      }
      var layer = document.createElement('div');
      layer.className = 'bubble-field';
      layer.setAttribute('aria-hidden', 'true');
      layer.setAttribute('data-bubbles-running', 'false');
      layer.setAttribute('data-bubble-layout', variant);
      var surface = { host: host, layer: layer, variant: variant, visible: !observer };
      surfaces.push(surface);
      drawBubbles(surface);
      host.appendChild(layer);
      if (observer) observer.observe(host);
    });

    function onBreakpointChange() {
      surfaces.forEach(drawBubbles);
      updateMotion();
    }

    function listen(query, handler) {
      if (query.addEventListener) query.addEventListener('change', handler);
      else query.addListener(handler);
    }

    listen(reduced, updateMotion);
    listen(phone, onBreakpointChange);
    document.addEventListener('visibilitychange', updateMotion);
    window.addEventListener('pagehide', function () { pageActive = false; updateMotion(); });
    window.addEventListener('pageshow', function () { pageActive = true; updateMotion(); });
    if (window.MutationObserver) {
      new MutationObserver(updateMotion).observe(document.body, {
        attributes: true,
        attributeFilter: ['class']
      });
    }
    updateMotion();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startBubbles, { once: true });
  } else {
    startBubbles();
  }
}());
