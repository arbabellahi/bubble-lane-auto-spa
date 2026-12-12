// Shared public-page partials (2026-12 redesign, v2 "Electric Wash").
// Pages place <!--site-header-->, <!--site-footer-->, <!--visit-->, <!--action-bar-->
// and <!--request-dialog--> where they belong. expandPartials() runs before the
// gift markup and the business-catalog tokens, so the [[...]] fields inside these
// partials follow the owner's saved settings exactly like page content does.

const icon = {
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect x="2" y="2" width="20" height="20" rx="5"/><path d="M16 11.4A4 4 0 1 1 12.6 8 4 4 0 0 1 16 11.4Z"/><path d="M17.5 6.5h0"/></svg>',
  tiktok: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d="M16.6 2h-3.3v13.2a2.9 2.9 0 1 1-2.9-2.9c.3 0 .6 0 .9.1V9a6.3 6.3 0 1 0 5.3 6.2V8.6a7.8 7.8 0 0 0 4.4 1.4V6.6a4.5 4.5 0 0 1-4.4-4.6Z"/></svg>',
};
export const DIRECTIONS = "https://www.google.com/maps/dir/?api=1&amp;destination=731+S+Addison+Rd,+Addison,+IL+60101&amp;destination_place_id=ChIJwU73bcayD4gRsXKPGFNo5nI";
export const INSTAGRAM = "https://www.instagram.com/bubblelaneautospa/";
export const TIKTOK = "https://www.tiktok.com/@bubble.lane.autospa";

export const siteHeader = `<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header" id="site-header">
  <div class="wrap header-inner">
    <a class="brand" href="/" aria-label="Bubble Lane Auto Spa home"><img src="/assets/bubble-lane-wordmark-v2.webp" width="960" height="168" alt="Bubble Lane Auto Spa"></a>
    <nav class="main-nav" id="main-nav" aria-label="Main navigation">
      <a href="/express-wash/">Express</a>
      <a href="/inside-out-car-wash/">Inside &amp; Out</a>
      <a href="/auto-detailing/">Detailing</a>
      <a href="/memberships/">Passes</a>
      <a href="/#prices">Prices</a>
      <a href="/#visit">Visit</a>
      <a class="nav-extra" href="/#work">Our work</a>
      <a class="nav-extra" href="/headlight-restoration/">Headlight restoration</a>
      <a class="nav-extra" href="/window-tint/">Window tint</a>
      <a class="nav-extra" href="/engine-wash/">Engine-bay cleaning</a>
      <a class="nav-extra" href="/dealers/">Dealer &amp; fleet</a>
      <a class="nav-extra nav-cta" href="/?service=Not%20sure%20yet#request" data-request="Not sure yet" data-request-generic>Request a time</a>
    </nav>
    <a class="header-phone" href="tel:+12243236938" aria-label="Call Bubble Lane at (224) 323-6938">${icon.phone}<span>(224) 323-6938</span></a>
    <a class="btn btn-sm header-cta" href="/?service=Not%20sure%20yet#request" data-request="Not sure yet" data-request-generic>Request a time</a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="main-nav"><span aria-hidden="true"></span>Menu</button>
  </div>
</header>`;

// The visit block doubles as a "how to spot us" guide: a real photo of the tunnel
// entrance with numbered markers that match the legend beside it.
export const visitSection = `<section class="section section-ice visit" id="visit" aria-labelledby="visit-heading">
  <div class="wrap">
    <div class="section-head-split section-head">
      <div><p class="eyebrow">Visit</p><h2 id="visit-heading">Find the <em>blue building.</em></h2></div>
      <div class="outlook"><p class="lane-chip" id="live-lane" aria-live="polite" hidden></p><aside class="wash-chip" id="wash-index" data-offers="[[offersEnabled]]" aria-label="Addison wash outlook" hidden><strong data-wash-title></strong> <span data-wash-detail></span> <a data-wash-action></a> <small data-wash-source></small></aside></div>
    </div>
    <div class="visit-grid">
      <figure class="spot-photo" data-reveal>
        <img src="/assets/work/shop-tunnel-entrance-640.webp" srcset="/assets/work/shop-tunnel-entrance-640.webp 640w, /assets/work/shop-tunnel-entrance-1200.webp 1200w" sizes="(min-width: 900px) 52vw, 92vw" width="1200" height="1600" alt="The Bubble Lane Auto Spa sign above the wash tunnel entrance at 731 S Addison Road, with a neon green Express Wash price sign on the left." loading="lazy" decoding="async">
        <span class="spot" style="--x:60%;--y:27%;--n:0" aria-hidden="true">1</span>
        <span class="spot" style="--x:13%;--y:36%;--n:1" aria-hidden="true">2</span>
        <span class="spot" style="--x:64%;--y:60%;--n:2" aria-hidden="true">3</span>
      </figure>
      <div class="visit-card" data-reveal style="--i:1">
        <address class="address"><strong>731 S Addison Road</strong>Addison, IL 60101</address>
        <div class="btn-row"><a class="btn" href="${DIRECTIONS}" target="_blank" rel="noopener" data-measure="directions">${icon.pin}Get directions</a><a class="btn btn-ghost" href="tel:+12243236938">${icon.phone}Call</a></div>
        <ol class="spot-legend">
          <li><span><strong>The Bubble Lane sign</strong>Blue building on Addison Road, formerly DLC Auto Spa.</span></li>
          <li><span><strong>Neon green price sign</strong>Express wash from [[minimum:express]]. No appointment.</span></li>
          <li><span><strong>Tunnel entrance</strong><span data-drive-in>Drive straight in. Our team guides you from there.</span><span class="weather-closure-note">Closed for weather.</span></span></li>
        </ol>
        <div><p class="eyebrow">Hours</p><div class="hours">[[hoursList]]</div></div>
        <div class="contact-lines"><a href="tel:+12243236938">(224) 323-6938</a><a href="mailto:info@bubblelaneautospa.com">info@bubblelaneautospa.com</a></div>
        <p class="area">Minutes from Lombard, Villa Park, Elmhurst, Bensenville and Bloomingdale.</p>
      </div>
    </div>
  </div>
</section>`;

export const siteFooter = `<footer class="site-footer">
  <div class="wrap">
    <div class="footer-grid">
      <div class="footer-brand"><img src="/assets/bubble-lane-wordmark-v2.webp" width="960" height="168" alt="Bubble Lane Auto Spa" loading="lazy" decoding="async"><p>Clean cars. Happier days.<br>Independent car care in Addison, Illinois.</p>
        <div class="socials"><a href="${INSTAGRAM}" target="_blank" rel="noopener" aria-label="Bubble Lane on Instagram">${icon.instagram}</a><a href="${TIKTOK}" target="_blank" rel="noopener" aria-label="Bubble Lane on TikTok">${icon.tiktok}</a></div></div>
      <div><h2>Services</h2><ul>
        <li><a href="/express-wash/">Express tunnel wash</a></li>
        <li><a href="/inside-out-car-wash/">Inside &amp; Out</a></li>
        <li><a href="/auto-detailing/">Full Detail &amp; hand wash</a></li>
        <li><a href="/memberships/">Monthly passes</a></li>
        <li><a href="/headlight-restoration/">Headlight restoration</a></li>
        <li><a href="/window-tint/">Window tint</a></li>
        <li><a href="/engine-wash/">Engine-bay cleaning</a></li>
        <li><a href="/dealers/">Dealer &amp; fleet care</a></li>
      </ul></div>
      <div><h2>Visit</h2><ul>
        <li><a href="${DIRECTIONS}" target="_blank" rel="noopener" data-measure="directions">731 S Addison Road, Addison, IL 60101</a></li>
        <li><a href="tel:+12243236938">(224) 323-6938</a></li>
        <li><a href="mailto:info@bubblelaneautospa.com">info@bubblelaneautospa.com</a></li>
        <li><a href="/#work">Our work</a></li>
      </ul><p class="footer-hours">[[hours]]</p></div>
    </div>
    <p class="footer-mark" aria-hidden="true">Bubble Lane</p>
    <div class="footer-meta"><span>© <span id="year">2026</span> Bubble Lane Auto Spa LLC</span><a href="/privacy#service-terms">Service terms</a><a href="/privacy#privacy">Privacy</a><a href="/privacy#credits">Credits</a><span>The 3D car is an illustration, not a customer vehicle. Vehicle makes shown do not imply manufacturer affiliation.</span></div>
  </div>
</footer>`;

export const actionBar = `<nav class="action-bar" aria-label="Quick actions" id="action-bar"><a class="btn btn-ghost action-call" href="tel:+12243236938" aria-label="Call (224) 323-6938">${icon.phone}</a><a class="btn btn-ghost" href="${DIRECTIONS}" target="_blank" rel="noopener" data-measure="directions">${icon.pin}Directions</a><a class="btn" href="/?service=Not%20sure%20yet#request" data-request="Not sure yet" data-request-generic>Request a time</a></nav>`;

export const requestDialog = `<dialog id="request-dialog" class="request-dialog booking-dialog on-light" aria-labelledby="request-title" aria-describedby="booking-intro">
  <button class="dialog-close" type="button" data-close-dialog aria-label="Close visit request">×</button>
  <div class="booking-header">
    <p class="booking-kicker">BUBBLE LANE AUTO SPA · ADDISON</p>
    <h2 id="request-title">Request a time.</h2>
    <p id="booking-intro">This sends a request, not a confirmed appointment. We call or text to confirm during opening hours.</p>
  </div>
  <ol class="booking-progress" aria-label="Request steps">
    <li class="is-current" data-booking-progress="0" aria-current="step"><span aria-hidden="true">1</span> Service</li>
    <li data-booking-progress="1"><span aria-hidden="true">2</span> When</li>
    <li data-booking-progress="2"><span aria-hidden="true">3</span> Contact</li>
  </ol>
  <form id="request-form" novalidate>
    <label class="booking-honeypot" aria-hidden="true">Leave this field blank<input name="_honey" type="text" tabindex="-1" autocomplete="off"></label>
    <section class="booking-step" data-booking-step="0" aria-labelledby="booking-step-service">
      <h3 id="booking-step-service" tabindex="-1" data-step-heading>Service &amp; vehicle</h3>
      <label for="request-service"><span id="request-service-label">Service</span>
        <select name="service" id="request-service" required>
          <option value="" data-base-prompt disabled hidden>Choose your base wash</option>
          <option value="Basic Express" data-engine-base hidden disabled>Basic Express · [[price:Basic Express]]</option>
          <option value="Ultimate Express" data-engine-base hidden disabled>Ultimate Express · [[price:Ultimate Express]]</option>
          <option value="Silver">Silver · from [[price:Silver]]</option>
          <option value="Gold">Gold · from [[price:Gold]]</option>
          <option value="Diamond">Diamond · from [[price:Diamond]]</option>
          <option value="Full Detail">Full Detail · from [[price:Full Detail]]</option>
          <option value="Hand Wash">Hand Wash · from [[price:Hand Wash]]</option>
          <option value="Premium Hand Wash">Premium Hand Wash · [[price:Premium Hand Wash]] total</option>
          <option value="Mini Headlight Polish">Mini Headlight Polish · [[price:Mini Headlight Polish]] for both</option>
          <option value="Regular Headlight Restoration">Regular Headlight Restoration · [[price:Regular Headlight Restoration]] for both</option>
          <option value="Basic Monthly">Basic Monthly · [[price:Basic Monthly]]/month</option>
          <option value="Ultimate Monthly">Ultimate Monthly · [[price:Ultimate Monthly]]/month</option>
          <option value="Silver Monthly">Silver Monthly · [[price:Silver Monthly]]/month, sedan</option>
          <option value="Gold Monthly">Gold Monthly · [[price:Gold Monthly]]/month, sedan</option>
          <option value="Diamond Monthly">Diamond Monthly · [[price:Diamond Monthly]]/month, sedan</option>
          <!--gold-gift-option-->
          <!--specialty-options-->
          <option value="Window Tint">Window Tint · from [[price:Window Tint]]</option>
          <option value="Dealer / fleet care">Dealer / fleet care inquiry</option>
          <option value="Not sure yet" selected>Not sure yet · help me choose</option>
        </select>
      </label>
      <div class="booking-grid">
        <label id="request-size-row" for="request-vehicle-size">Vehicle size
          <select name="vehicle_size" id="request-vehicle-size" required>
            <option value="0">Sedan · base price</option>
            <option value="499">SUV / crossover · +[[extra:suv]]</option>
            <option value="999">3-row / pickup / van · +[[extra:large]]</option>
          </select>
        </label>
        <label for="request-vehicle">Make &amp; model
          <input id="request-vehicle" name="vehicle" required minlength="2" maxlength="100" placeholder="e.g. Honda CR-V" autocomplete="off">
        </label>
      </div>
      <label id="request-engine-row" for="request-engine" hidden>
        <input type="checkbox" id="request-engine" name="engine" value="1">
        <span>Add engine-bay cleaning <strong>from [[price:Engine Wash]]</strong></span>
      </label>
      <fieldset id="request-dealer-fields" hidden disabled><legend>Business &amp; fleet needs</legend><label for="request-business-name">Business name<input id="request-business-name" name="business_name" maxlength="160" autocomplete="organization"></label><label for="request-vehicle-volume">Approximate vehicle volume<input id="request-vehicle-volume" name="vehicle_volume" maxlength="120" placeholder="e.g. 10 cars per week"></label><label for="request-services-needed">Services needed<textarea id="request-services-needed" name="services_needed" maxlength="500" rows="2" placeholder="Wash, interior care, full details…"></textarea></label><label for="request-business-schedule">Preferred schedule<input id="request-business-schedule" name="schedule" maxlength="300" placeholder="Days, frequency or planned start date"></label></fieldset>
      <p id="request-monthly-summary" class="request-monthly-summary" hidden></p>
      <div id="request-coupon-row" class="request-coupon-row">
        <label for="request-coupon" id="request-coupon-label">Choose an offer</label>
        <select id="request-coupon" name="coupon" aria-describedby="request-coupon-help"><option value="">No offer</option><option value="BUBBLE10">BUBBLE10 · [[percent:BUBBLE10]]% off your first wash or detail</option><option value="BUBBLE20">BUBBLE20 · [[percent:BUBBLE20]]% off your first membership month</option></select>
        <p id="request-coupon-help">One eligible offer per visit. Eligibility is checked at the spa. No review or photo required.</p>
      </div>
      <div id="request-estimate" aria-live="polite" aria-atomic="true">
        <div class="booking-estimate-top"><span>Menu estimate</span><strong id="request-estimate-price">We’ll help you choose</strong></div>
        <p id="request-estimate-label">Service guidance</p>
        <p id="request-estimate-scope">Tell us what your car needs.</p>
        <p id="request-offer-summary" hidden></p>
        <p id="request-renewal-summary" hidden></p>
      </div>
    </section>
    <section class="booking-step" data-booking-step="1" aria-labelledby="booking-step-time" hidden>
      <h3 id="booking-step-time" tabindex="-1" data-step-heading>When works for you?</h3>
      <div class="booking-grid">
        <label for="request-date">Preferred date <span>optional</span>
          <input id="request-date" name="preferred_date" type="date" aria-describedby="booking-date-help booking-date-error">
        </label>
        <label for="request-time">Preferred time
          <select id="request-time" name="preferred_time" aria-describedby="booking-date-help">
            <option value="flexible">I’m flexible</option>
            <option value="morning">[[window:morning]]</option>
            <option value="afternoon">[[window:afternoon]]</option>
            <option value="late">[[window:late]]</option>
          </select>
        </label>
      </div>
      <p id="booking-date-error" role="status" class="booking-date-note" hidden></p>
      <p id="booking-date-help" class="booking-date-note"><strong>[[hours]] · Chicago time.</strong><br>Leave the date blank if you’re flexible.</p>
      <label for="request-notes">Anything we should know? <span>optional</span>
        <textarea id="request-notes" name="notes" rows="3" maxlength="600" placeholder="Pet hair, heavy dirt, stains or a special request…"></textarea>
      </label>
    </section>
    <section class="booking-step" data-booking-step="2" aria-labelledby="booking-step-contact" hidden>
      <h3 id="booking-step-contact" tabindex="-1" data-step-heading>How do we reach you?</h3>
      <div class="booking-grid">
        <label for="request-name">Your name
          <input id="request-name" name="name" autocomplete="name" required minlength="2" maxlength="100" placeholder="First and last name">
        </label>
        <label for="request-phone">Phone number
          <input id="request-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="40" placeholder="Best number to reach you">
        </label>
      </div>
      <label for="request-email">Email <span>optional</span>
        <input id="request-email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="160" placeholder="you@example.com">
      </label>
      <fieldset id="request-engine-terms" class="engine-notice" hidden>
        <legend>Engine-bay cleaning at the owner’s risk</legend>
        <label for="request-engine-ack"><input type="checkbox" id="request-engine-ack" name="engine_notice" value="[[engineVersion]]" disabled><span>[[engineRisk]]</span></label>
      </fieldset>
      <div class="booking-review" aria-labelledby="booking-review-title">
        <h4 id="booking-review-title">Your request at a glance</h4>
        <dl>
          <div><dt>Service</dt><dd id="booking-review-service">Gold</dd></div>
          <div><dt>Vehicle</dt><dd id="booking-review-vehicle">Sedan</dd></div>
          <div><dt>Preferred</dt><dd id="booking-review-time">Flexible</dd></div>
          <div class="booking-review-price"><dt>Estimate</dt><dd><strong id="booking-review-price">[[price:Gold]]</strong><small id="booking-review-qualifier">Non-member estimate · additional care priced separately</small><small id="booking-review-renewal" hidden></small></dd></div>
        </dl>
      </div>
    </section>
    <div class="booking-actions">
      <button type="button" id="booking-back" hidden>Back</button>
      <button class="button" type="submit" id="booking-next"><span data-next-label>Continue</span></button>
    </div>
    <p id="booking-send-help" hidden>Our team confirms the time and final price. <a href="/privacy#service-terms" target="_blank" rel="noopener">Service terms</a> · <a href="/privacy#privacy" target="_blank" rel="noopener">Privacy</a></p>
    <p id="form-status" role="status" aria-live="polite" tabindex="-1"></p>
    <section id="booking-success" class="booking-success" aria-labelledby="booking-success-heading" hidden>
      <span class="booking-success-icon" aria-hidden="true">✓</span>
      <h3 id="booking-success-heading" tabindex="-1">Request received.</h3>
      <p>Your request is saved. It is not an appointment yet: our team will call or text during opening hours to confirm the time and price.</p>
      <p class="booking-reference">Your reference <strong id="booking-success-reference"></strong></p>
      <div class="booking-review">
        <h4>Your request</h4>
        <dl>
          <div><dt>Service</dt><dd id="booking-success-service"></dd></div>
          <div><dt>Vehicle</dt><dd id="booking-success-vehicle"></dd></div>
          <div><dt>Preferred</dt><dd id="booking-success-time"></dd></div>
        </dl>
      </div>
      <p id="booking-success-offer" hidden></p>
      <p id="booking-success-renewal" hidden></p>
      <div class="booking-success-actions">
        <button type="button" class="button" data-close-dialog>Done</button>
        <button type="button" id="booking-new-request">Start another request</button>
      </div>
    </section>
  </form>
  <p class="booking-call">Same-day care? Call <a href="tel:+12243236938">(224) 323-6938</a></p>
</dialog>
<dialog id="photo-dialog" class="lightbox" aria-label="Customer photo"><button class="dialog-close" type="button" data-close-dialog aria-label="Close photo">×</button><img id="photo-dialog-image" alt="" decoding="async"><p id="photo-dialog-caption"></p></dialog>`;

export function expandPartials(template: string): string {
  return template
    .replace("<!--site-header-->", () => siteHeader)
    .replace("<!--site-footer-->", () => siteFooter)
    .replace("<!--visit-->", () => visitSection)
    .replace("<!--action-bar-->", () => actionBar)
    .replace("<!--request-dialog-->", () => requestDialog);
}
