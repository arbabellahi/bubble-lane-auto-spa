(function () {
  'use strict';

  function startBubbles() {
    var hosts = Array.from(document.querySelectorAll('.bubble-surface'));
    if (!hosts.length) return;

    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var phone = window.matchMedia('(max-width: 640px)');
    var pageActive = true;
    var surfaces = [];

    // x%, y%, diameter, opacity, seconds, horizontal drift, vertical drift.
    // The service preset stays in the gutters, clear of package descriptions.
    var layouts = {
      hero: {
        desktop: [
          [4, 20, 62, .55, 23, 7, -21],
          [94, 18, 122, .56, 28, -11, 25],
          [77, 10, 35, .66, 19, 6, 19],
          [99, 59, 166, .40, 32, -12, -29],
          [51, 81, 51, .50, 24, 9, -20],
          [8, 77, 90, .42, 29, -8, 22],
          [85, 85, 30, .70, 21, -7, -18]
        ],
        phone: [
          [96, 22, 77, .48, 27, -6, 18],
          [3, 64, 52, .48, 25, 5, -17],
          [92, 78, 34, .64, 22, -4, -15],
          [69, 9, 25, .58, 21, 4, 13]
        ]
      },
      edge: {
        desktop: [
          [0, 7, 108, .53, 25, 8, -20],
          [99, 14, 76, .66, 23, -7, 22],
          [2, 43, 43, .60, 28, -7, 18],
          [100, 56, 140, .40, 32, -8, -24],
          [0, 82, 93, .52, 27, 9, -18],
          [98, 95, 46, .64, 22, -5, 16]
        ],
        phone: [
          [0, 4, 52, .48, 25, 3, -13],
          [101, 48, 68, .42, 30, -4, 16],
          [0, 88, 46, .52, 26, 3, -14]
        ]
      },
      strip: {
        desktop: [
          [2, 24, 86, .53, 25, 8, -20],
          [36, 9, 38, .61, 22, -6, 18],
          [93, 30, 112, .43, 30, -11, 24],
          [61, 91, 59, .49, 27, 8, -22],
          [15, 88, 32, .66, 20, -5, -16]
        ],
        phone: [
          [98, 17, 65, .48, 28, -5, 16],
          [1, 61, 47, .48, 25, 4, -15],
          [83, 94, 29, .62, 22, -4, -13]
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
