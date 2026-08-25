/* ===================================================================
   PATHEU — SCROLL-DRIVEN STORYTELLING
   No backend. No network requests. No email collection, no accounts.
   Everything below runs entirely client-side.
   =================================================================== */

const REDUCE_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

document.addEventListener('DOMContentLoaded', () => {
  initProgressRail();
  initRevealOnScroll();
  initJourneyScrolly();
  initDelayScrolly();
  initStationScrolly();
  initFeedbackPrompts();
  initFinalCta();
  initAnalyticsStub();
});

/* ---------------------------------------------------------------
   Shared: progress (0–1) of a tall section based on scroll position.
   0 = top of section just reached the top of viewport
   1 = bottom of section reaches the bottom of viewport
--------------------------------------------------------------- */
function getSectionProgress(section) {
  const rect = section.getBoundingClientRect();
  const total = rect.height - window.innerHeight;
  if (total <= 0) return 1;
  const progressed = -rect.top;
  return Math.min(1, Math.max(0, progressed / total));
}

/* ---------------------------------------------------------------
   Top progress rail — a thin animated line, echoing the railway
   motif, that fills as the visitor moves through the whole page.
--------------------------------------------------------------- */
function initProgressRail() {
  const fill = document.getElementById('progressFill');
  if (!fill) return;

  function update() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? window.scrollY / scrollable : 0;
    fill.style.width = `${Math.min(1, Math.max(0, progress)) * 100}%`;
  }

  update();
  window.addEventListener('scroll', () => requestAnimationFrame(update), { passive: true });
  window.addEventListener('resize', update);
}

/* ---------------------------------------------------------------
   Generic reveal-on-scroll for non-scroll-scrubbed sections
--------------------------------------------------------------- */
function initRevealOnScroll() {
  const targets = document.querySelectorAll('.reveal');
  if (!targets.length) return;

  if (REDUCE_MOTION || !('IntersectionObserver' in window)) {
    targets.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.2, rootMargin: '0px 0px -60px 0px' }
  );

  targets.forEach((el) => observer.observe(el));
}

/* ---------------------------------------------------------------
   SECTION 2 — The journey (scroll-scrubbed)
   The route path draws itself, the train marker moves along it,
   and one of four city panels is active at a time.
--------------------------------------------------------------- */
function initJourneyScrolly() {
  const section = document.getElementById('journey');
  const path = document.getElementById('journeyPath');
  const train = document.getElementById('journeyTrain');
  const stops = document.querySelectorAll('#journeyStops .journey-map__stop');
  const panels = document.querySelectorAll('#journeyPanels .journey-panel');
  if (!section || !path || !train) return;

  const length = path.getTotalLength();
  path.style.strokeDasharray = String(length);

  function render(progress) {
    path.style.strokeDashoffset = String(length * (1 - progress));

    const point = path.getPointAtLength(progress * length);
    train.setAttribute('transform', `translate(${point.x}, ${point.y})`);

    const activeIndex = Math.min(3, Math.floor(progress * 4));
    stops.forEach((stop) => {
      stop.classList.toggle('is-active', Number(stop.dataset.stop) <= activeIndex);
    });
    panels.forEach((panel) => {
      panel.classList.toggle('is-active', Number(panel.dataset.stop) === activeIndex);
    });
  }

  if (REDUCE_MOTION) {
    render(1);
    return;
  }

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      render(getSectionProgress(section));
      ticking = false;
    });
  }

  render(0);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
}

/* ---------------------------------------------------------------
   SECTION 3 — The delay (scroll-scrubbed)
   Delay ticks up, connection status morphs SAFE → TIGHT → AT RISK,
   and the headline crossfades from "just a delay" to "changes
   your journey".
--------------------------------------------------------------- */
function initDelayScrolly() {
  const section = document.getElementById('delay');
  const headline = section?.querySelector('.delay-headline');
  const deltaEl = document.getElementById('delayDelta');
  const statusEl = document.getElementById('delayStatus');
  const statusText = document.getElementById('delayStatusText');
  const meterFill = document.getElementById('delayMeterFill');
  if (!section || !deltaEl || !statusEl) return;

  const STATES = [
    { until: 0.35, minutes: 5, key: 'safe', label: 'SAFE', meter: '100%', color: 'var(--safe)' },
    { until: 0.7, minutes: 10, key: 'tight', label: 'TIGHT', meter: '55%', color: 'var(--tight)' },
    { until: 1.01, minutes: 15, key: 'risk', label: 'AT RISK', meter: '18%', color: 'var(--risk)' },
  ];

  function render(progress) {
    const state = STATES.find((s) => progress < s.until) || STATES[STATES.length - 1];

    deltaEl.innerHTML = `+${state.minutes}<span>min</span>`;
    statusEl.setAttribute('data-state', state.key);
    statusText.textContent = state.label;
    meterFill.style.width = state.meter;
    meterFill.style.background = state.color;
    headline?.classList.toggle('is-swapped', progress > 0.55);
  }

  if (REDUCE_MOTION) {
    render(1);
    return;
  }

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      render(getSectionProgress(section));
      ticking = false;
    });
  }

  render(0);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
}

/* ---------------------------------------------------------------
   SECTION 6 — Station Mode (scroll-scrubbed)
   The corridor→stairs→platform path draws itself as you scroll;
   the walking-time counter ticks down to match.
--------------------------------------------------------------- */
function initStationScrolly() {
  const section = document.getElementById('station-mode');
  const path = document.getElementById('stationPath');
  const walkNum = document.getElementById('stationWalkNum');
  const finalEl = document.getElementById('stationFinal');
  const waypoints = [
    { el: document.getElementById('wpCorridor'), at: 0.08 },
    { el: document.getElementById('wpStairs'), at: 0.4 },
    { el: document.getElementById('wpHall'), at: 0.68 },
  ];
  if (!section || !path) return;

  const length = path.getTotalLength();
  path.style.strokeDasharray = String(length);

  function render(progress) {
    path.style.strokeDashoffset = String(length * (1 - progress));
    if (walkNum) walkNum.textContent = String(Math.max(0, Math.round(6 * (1 - progress))));
    if (finalEl) finalEl.classList.toggle('is-visible', progress > 0.92);
    waypoints.forEach((wp) => wp.el?.classList.toggle('is-active', progress >= wp.at));
  }

  if (REDUCE_MOTION) {
    render(1);
    return;
  }

  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      render(getSectionProgress(section));
      ticking = false;
    });
  }

  render(0);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
}

/* ---------------------------------------------------------------
   Inline feedback prompts (after Connection Guardian, after
   Station Mode). A single tap records one anonymous, aggregated
   signal — never an identity, never free text, never an email.
--------------------------------------------------------------- */
function initFeedbackPrompts() {
  document.querySelectorAll('[data-feedback]').forEach((block) => {
    const buttons = block.querySelectorAll('.feedback__options button');
    const thanks = block.querySelector('.feedback__thanks');
    const id = block.dataset.analyticsId || 'unknown';

    buttons.forEach((button) => {
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        buttons.forEach((b) => {
          const selected = b === button;
          b.classList.toggle('is-selected', selected);
          b.setAttribute('aria-pressed', String(selected));
        });
        block.setAttribute('data-answered', 'true');
        if (thanks) thanks.hidden = false;

        trackEvent(`feedback_${id}`, { value: button.dataset.value });
      });
    });
  });
}

/* ---------------------------------------------------------------
   SECTION 11 — Final CTA: "Would Patheu help you?"
   -----------------------------------------------------------------
   Replaces a traditional email waitlist. No address, no account —
   just one tap that records a single anonymous interest signal,
   used only to gauge whether the concept is worth building further.
--------------------------------------------------------------- */
function initFinalCta() {
  const options = document.getElementById('finalCtaOptions');
  const thanks = document.getElementById('finalCtaThanks');
  if (!options || !thanks) return;

  const buttons = options.querySelectorAll('button');
  buttons.forEach((button) => {
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      buttons.forEach((b) => {
        const selected = b === button;
        b.classList.toggle('is-selected', selected);
        b.setAttribute('aria-pressed', String(selected));
      });

      trackEvent('final_response', { value: button.dataset.value });

      options.hidden = true;
      thanks.hidden = false;
      thanks.scrollIntoView({ behavior: REDUCE_MOTION ? 'auto' : 'smooth', block: 'center' });
    });
  });
}

/* ---------------------------------------------------------------
   PRIVACY-MINIMISED ANALYTICS — FRONTEND DEMO STUB
   -----------------------------------------------------------------
   Goal: understand, in aggregate, whether the concept is interesting
   — not who is looking at it. This demo never sends anything over
   the network; every event is only logged to the console so you can
   see the event stream while testing.

   Events currently tracked (see calls to trackEvent() throughout
   this file and the IntersectionObserver hooks below):
     - page_visit
     - journey_reached
     - guardian_viewed
     - station_reached
     - feedback_guardian        { value: 'yes' | 'maybe' | 'not-sure' }
     - feedback_station         { value: 'yes' | 'maybe' | 'not-sure' }
     - final_response           { value: 'yes' | 'maybe' | 'not-for-me' }

   THIS VERSION MAKES NO NETWORK REQUESTS OF ANY KIND. There is no
   Google Analytics, no tag manager, no pixel, no third-party script,
   no cookie, and no fingerprinting anywhere in this file.

   TO CONNECT A REAL, PRIVACY-COMPLIANT PROVIDER LATER (not now):
   Replace the body of `trackEvent` below with a call to whatever
   aggregate-only analytics approach you choose later — for example a
   minimal, self-hosted, cookie-free event log. Any such integration
   should be added deliberately, in its own step, and only alongside
   the appropriate consent and privacy notice for your jurisdiction —
   never as a silent addition to this demo.
--------------------------------------------------------------- */
function trackEvent(name, detail) {
  // DEMO ONLY: this is the entire implementation. It logs to the
  // console for local testing and does nothing else — no request,
  // no storage, no cookie is created.
  console.info(`[patheu:event] ${name}`, detail || {});
}

function initAnalyticsStub() {
  trackEvent('page_visit');

  const milestones = [
    { id: 'journey', event: 'journey_reached' },
    { id: 'guardian', event: 'guardian_viewed' },
    { id: 'station-mode', event: 'station_reached' },
  ];

  if (!('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const milestone = milestones.find((m) => m.id === entry.target.id);
        if (milestone) {
          trackEvent(milestone.event);
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.4 }
  );

  milestones.forEach((m) => {
    const el = document.getElementById(m.id);
    if (el) observer.observe(el);
  });
}
