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
    // A few small soap bubbles stay in the gutters, clear of photos and prices.
    // Fewer spheres on phones keep both the layout and motion light.
    var layouts = {
      hero: {
        desktop: [
          [2, 22, 24, .68, 19, 5, -26],
          [97, 25, 58, .63, 24, -5, -34],
          [99, 61, 35, .64, 22, -6, -29],
          [2, 80, 48, .56, 26, 6, -28],
          [94, 92, 18, .70, 18, -3, -22]
        ],
        phone: [
          [98, 17, 40, .64, 24, -3, -23],
          [1, 53, 28, .60, 22, 3, -18],
          [99, 89, 20, .66, 20, -3, -20]
        ]
      },
      edge: {
        desktop: [
          [1, 14, 42, .62, 23, 4, -28],
          [99, 52, 60, .52, 28, -5, -32],
          [1, 90, 24, .67, 21, 3, -22]
        ],
        phone: [
          [0, 17, 30, .60, 25, 2, -20],
          [100, 74, 38, .55, 27, -3, -22]
        ]
      },
      strip: {
        desktop: [
          [2, 26, 48, .60, 24, 4, -27],
          [98, 78, 60, .53, 28, -5, -31],
          [95, 16, 20, .68, 20, -3, -22]
        ],
        phone: [
          [99, 20, 36, .60, 25, -3, -21],
          [0, 85, 24, .64, 22, 2, -18]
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
