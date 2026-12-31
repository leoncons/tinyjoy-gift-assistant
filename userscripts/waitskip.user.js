// ==UserScript==
// @name         WaitSkip
// @namespace    waitskip
// @version      1.0.0
// @description  Fast-forwards client-side download/link countdowns and rings the real download button on pages with decoys. No account, limits or tracking.
// @match        *://*/*
// @run-at       document-start
// @sandbox      raw
// @grant        unsafeWindow
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// ==/UserScript==

/*
 * Flow:
 *   1. clock    - wraps the page's timers. Behaves normally until warp() is called.
 *   2. watcher  - finds numbers that lose ~1 per second, and percentages that climb.
 *   3. judge    - ignores OTP, session, checkout, exam, sale and media timers.
 *   4. skipper  - warps the clock so the page's own code finishes its wait.
 *                 If that fails, unlocks the button directly.
 *   5. finder   - rings the likeliest real download button when decoys exist.
 *
 * Limits: waits checked on the server, CAPTCHAs, and timers inside Web Workers
 * are not skipped.
 */
(function () {
  'use strict';

  const page = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;

  // Only the top page and same-origin frames. Ad and widget frames are ignored.
  const isTop = window.top === window;
  if (!isTop) {
    try {
      if (window.top.location.origin !== location.origin) return;
    } catch (_) {
      return;
    }
  }

  // ---------------------------------------------------------------- settings
  const host = location.hostname;
  const settings = {
    enabled: GM_getValue('enabled', true),
    finder: GM_getValue('finder', true),
    offHosts: GM_getValue('offHosts', []),
  };
  const offHere = settings.offHosts.includes(host);
  const active = settings.enabled && !offHere;

  if (isTop) {
    const save = (key, value) => { GM_setValue(key, value); location.reload(); };
    GM_registerMenuCommand(settings.enabled ? 'Turn off everywhere' : 'Turn on everywhere',
      () => save('enabled', !settings.enabled));
    GM_registerMenuCommand(offHere ? 'Turn on for this site' : 'Turn off for this site',
      () => save('offHosts', offHere ? settings.offHosts.filter((h) => h !== host) : [...settings.offHosts, host]));
    GM_registerMenuCommand(settings.finder ? 'Hide download finder' : 'Show download finder',
      () => save('finder', !settings.finder));
    if (active) {
      GM_registerMenuCommand('Fast-forward this page 60 seconds', () => {
        clock.warp(60);
        later(() => clock.stop(), 2000);
        toast('Fast-forwarded 60 seconds');
      });
    }
  }
  if (!active) return;

  // ------------------------------------------------------------------- clock
  // Native references. The script's own timing never goes through the wrappers.
  const nativeTimeout = page.setTimeout.bind(page);
  const nativeClear = page.clearTimeout.bind(page);
  const RealDate = page.Date;
  const realNow = RealDate.now.bind(RealDate);
  const realPerf = page.performance.now.bind(page.performance);

  const later = (fn, ms) => nativeTimeout(fn, ms);

  const clock = (() => {
    const MAX_WARP_MS = 12000;
    const jobs = new Map();       // id the page holds -> job
    let speed = 1;
    let mark = realPerf();        // real time of the last speed change
    let gained = 0;               // virtual ms ahead of real time at `mark`
    let datesPatched = false;
    let guard = 0;

    const ahead = () => gained + (realPerf() - mark) * (speed - 1);
    const virtual = () => realPerf() + ahead();

    function arm(job) {
      job.handle = nativeTimeout(() => run(job), Math.max(0, job.due - virtual()) / speed);
      return job.handle;
    }

    function run(job) {
      if (job.every === null) {
        jobs.delete(job.id);
      } else {
        // Re-arm first so a throwing callback cannot kill the interval.
        job.due = virtual() + job.every;
        arm(job);
      }
      job.fn.apply(page, job.args);
    }

    function schedule(fn, delay, args, repeat) {
      const ms = Math.max(0, Number(delay) || 0);
      const job = { fn, args, every: repeat ? ms : null, due: virtual() + ms };
      job.id = arm(job);
      jobs.set(job.id, job);
      return job.id;
    }

    function cancel(id) {
      const job = jobs.get(id);
      jobs.delete(id);
      nativeClear(job ? job.handle : id);
    }

    const nativeInterval = page.setInterval.bind(page);
    page.setTimeout = function setTimeout(fn, delay, ...args) {
      return typeof fn === 'function' ? schedule(fn, delay, args, false) : nativeTimeout(fn, delay);
    };
    page.setInterval = function setInterval(fn, delay, ...args) {
      return typeof fn === 'function' ? schedule(fn, delay, args, true) : nativeInterval(fn, delay);
    };
    page.clearTimeout = function clearTimeout(id) { cancel(id); };
    page.clearInterval = function clearInterval(id) { cancel(id); };

    // Date, performance.now and frame timestamps stay native until the first warp.
    function patchDates() {
      if (datesPatched) return;
      datesPatched = true;
      const now = () => Math.floor(realNow() + ahead());
      page.Date = new Proxy(RealDate, {
        construct: (target, args, self) => Reflect.construct(target, args.length ? args : [now()], self),
        apply: () => new RealDate(now()).toString(),
        get: (target, key) => (key === 'now' ? now : Reflect.get(target, key)),
      });
      page.performance.now = () => virtual();
      const nativeFrame = page.requestAnimationFrame.bind(page);
      page.requestAnimationFrame = (fn) => nativeFrame((stamp) => fn(stamp + ahead()));
    }

    function setSpeed(next) {
      gained = ahead();
      mark = realPerf();
      speed = next;
      for (const job of jobs.values()) {
        nativeClear(job.handle);
        arm(job);
      }
    }

    return {
      /** Runs about `seconds` of page time in roughly one second. */
      warp(seconds) {
        patchDates();
        setSpeed(Math.min(400, Math.max(8, Math.ceil(seconds / 1.2))));
        nativeClear(guard);
        guard = later(() => this.stop(), MAX_WARP_MS);
      },
      stop() {
        nativeClear(guard);
        if (speed !== 1) setSpeed(1);
      },
    };
  })();

  // --------------------------------------------------------------- utilities
  const CONTROLS = 'a, button, input[type="submit"], input[type="button"], [role="button"]';
  const MARK = 'data-waitskip';

  const isOurs = (el) => !!el.closest(`[${MARK}]`);

  /** Text of a node, or null once it exceeds `max` characters. */
  function shortText(node, max, skip) {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    let out = '';
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (skip && skip(n.parentElement)) continue;
      out += n.nodeValue + ' ';
      if (out.length > max) return null;
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  function isVisible(el) {
    if (!el.isConnected) return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  }

  function labelOf(el) {
    const img = el.querySelector('img[alt]');
    return [el.textContent, el.value, el.getAttribute('aria-label'), el.title, img && img.alt]
      .filter((part) => typeof part === 'string').join(' ').replace(/\s+/g, ' ').trim().slice(0, 140);
  }

  function namesOf(el) {
    return `${el.getAttribute('class') || ''} ${el.id || ''}`;
  }

  let toastBox = null;
  let toastHide = 0;
  function toast(message) {
    if (!toastBox) {
      toastBox = document.createElement('div');
      toastBox.setAttribute(MARK, '');
      toastBox.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;padding:10px 14px;'
        + 'border-radius:8px;background:#12343b;color:#fff;font:600 13px/1.4 system-ui,sans-serif;'
        + 'box-shadow:0 4px 16px rgba(0,0,0,.35);pointer-events:none';
    }
    toastBox.textContent = `WaitSkip: ${message}`;
    document.documentElement.appendChild(toastBox);
    nativeClear(toastHide);
    toastHide = later(() => toastBox.remove(), 4000);
  }

  // ------------------------------------------------------------------- judge
  const WAITING = /\b(wait|download\w*|link|file|ready|generat\w+|prepar\w+|unlock\w*|redirect\w*)\b/i;
  const CLEARLY_WAITING = /please wait|download|(your|get|the) (link|file)|link (will|is)|generating|preparing|redirect/i;
  const SITE_TIMER = new RegExp([
    'resend', 're-send', '\\botp\\b', 'one[- ]time', '(verification|security) code', 'code expires',
    'session', 'sign(ed)? out', 'log(ged)? ?out', 'inactiv', 'quiz', 'exam\\b', 'question \\d',
    'time (left|remaining)', 'auction', '\\bbids?\\b', 'checkout', '\\bcart\\b', 'reserv', 'booking',
    'payment', 'order expires', 'refresh', 'try again in', 'too many', 'locked for', 'cool-?down',
    'rate limit', 'upload', 'skip ad', 'ad ends',
  ].join('|'), 'i');
  const PROMO_TIMER = /\b(offer|sale|deal|discount|coupon|ends (in|soon|today)|hurry|limited time|in stock|launch|starts in|webinar|giveaway|days?|hours?)\b|% ?off/i;
  const MEDIA = 'video, audio, [class*="player" i]';

  /** null = leave this timer alone. Otherwise says how clearly it is a wait. */
  function judge(el) {
    if (el.closest(MEDIA)) return null;
    // Labels of other buttons say nothing about what this timer is for.
    const otherButton = (parent) => {
      const control = parent && parent.closest(CONTROLS);
      return !!control && !control.contains(el);
    };
    let text = '';
    for (let node = el, i = 0; node && node !== document.documentElement && i < 5; node = node.parentElement, i++) {
      const wider = shortText(node, 320, otherButton);
      if (wider === null) break;
      text = wider;
      if (text.length >= 60) break;
    }
    if (SITE_TIMER.test(text)) return null;
    const waiting = WAITING.test(text);
    if (!waiting && PROMO_TIMER.test(text)) return null;
    return { waiting, clear: CLEARLY_WAITING.test(text) };
  }

  // -------------------------------------------------------------------- gate
  const ACTION = /download|continue|proceed|unlock|skip|get (the |your |my )?(link|file|access)|(open|show|view|visit|create|generate) (the |your )?link|go to (the )?(link|site|page)|\b(next|verify|claim|start|click here|submit)\b/i;
  const PAGE_CHROME = /modal|menu|navbar|dropdown|popup|tooltip|sidebar|drawer|cookie|consent|footer|header|share|social/i;
  const CAPTCHA = 'iframe[src*="captcha"], iframe[src*="turnstile"], iframe[src*="challenges.cloudflare"], .g-recaptcha, .h-captcha, .cf-turnstile';

  /** 'disabled', 'hidden', 'faded', or null when the control is usable. */
  function lockOf(el, stop) {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('disabled')) return 'disabled';
    let faded = false;
    for (let node = el; node && node !== stop; node = node.parentElement) {
      const css = getComputedStyle(node);
      if (css.display === 'none' || css.visibility === 'hidden') return 'hidden';
      if (css.pointerEvents === 'none' || Number(css.opacity) < 0.5) faded = true;
    }
    return faded ? 'faded' : null;
  }

  /** The button may be locked because a form is incomplete, not by a timer. */
  function waitsForInput(el) {
    const form = el.closest('form');
    return !!form && [...form.querySelectorAll('input, textarea, select')]
      .some((f) => !/^(hidden|submit|button|image|reset)$/.test(f.type) && isVisible(f));
  }

  function inPageChrome(el, stop) {
    for (let node = el.parentElement; node && node !== stop; node = node.parentElement) {
      if (/^(NAV|HEADER|FOOTER|ASIDE|DIALOG)$/.test(node.tagName) || PAGE_CHROME.test(namesOf(node))) return true;
    }
    return false;
  }

  /** Nearest locked action button around the timer. */
  function findGate(timerEl) {
    const own = timerEl.closest(CONTROLS);
    if (own && lockOf(own, own.parentElement) && !waitsForInput(own)) return { el: own, scope: own.parentElement };

    let scope = timerEl.parentElement;
    for (let level = 0; scope && scope !== document.documentElement && level < 6; level++, scope = scope.parentElement) {
      const controls = scope.querySelectorAll(CONTROLS);
      if (controls.length > 120) return null;
      const locked = [...controls].filter((el) => {
        if (isOurs(el)) return false;
        const label = labelOf(el);
        if (!ACTION.test(label) || SITE_TIMER.test(label)) return false;
        const lock = lockOf(el, scope);
        return lock && (lock === 'disabled' || !inPageChrome(el, scope)) && !waitsForInput(el);
      });
      if (locked.length) {
        return { el: locked.find((el) => /download|link/i.test(labelOf(el))) || locked[0], scope };
      }
    }
    return null;
  }

  function unlock(gate) {
    if (gate.scope.querySelector(CAPTCHA)) return false;
    const { el, scope } = gate;
    if ('disabled' in el) el.disabled = false;
    el.removeAttribute('disabled');
    el.removeAttribute('aria-disabled');
    el.classList.remove('disabled');
    for (let node = el; node && node !== scope; node = node.parentElement) {
      node.hidden = false;
      const css = getComputedStyle(node);
      if (css.display === 'none') {
        node.style.removeProperty('display');
        if (getComputedStyle(node).display === 'none') {
          node.style.setProperty('display', node === el ? 'inline-block' : 'block', 'important');
        }
      }
      if (css.visibility === 'hidden') node.style.setProperty('visibility', 'visible', 'important');
      if (css.pointerEvents === 'none') node.style.setProperty('pointer-events', 'auto', 'important');
      if (Number(css.opacity) < 0.5) node.style.setProperty('opacity', '1', 'important');
    }
    return !lockOf(el, scope);
  }

  // ----------------------------------------------------------------- skipper
  const MAX_WAIT = 900;          // seconds; anything longer is not a download wait
  const MAX_SKIPS = 8;           // per page load
  let skips = 0;
  let busy = false;

  function finished(track) {
    if (!isVisible(track.el)) return true;
    if (track.up) return track.value >= 100;
    return track.value <= 0 || (!track.bar && !/\d/.test(shortText(track.el, 160) || ''));
  }

  function skip(track, secondsLeft) {
    if (busy || track.done || skips >= MAX_SKIPS || !isVisible(track.el)) return;
    const verdict = judge(track.el);
    if (!verdict) { track.done = true; return; }

    const gate = findGate(track.el);
    if (!gate && !verdict.clear) return;               // a button may still appear
    if (track.up && !verdict.waiting) return;

    busy = true;
    track.done = true;
    skips++;
    clock.warp(secondsLeft);

    const deadline = realPerf() + 4500;
    let slowed = false;
    const end = (message) => {
      clock.stop();
      busy = false;
      if (message) toast(message);
      finder.queue(200);
    };
    const check = () => {
      const over = finished(track);
      const open = gate && (gate.el.isConnected ? !lockOf(gate.el, gate.scope) : over);
      if (gate ? open : over) { end('timer skipped'); return; }
      // Countdown done, button still locked: the page may be fetching its link.
      if (over && !slowed) { slowed = true; clock.stop(); }
      if (realPerf() < deadline) { later(check, 120); return; }
      // Progress can be real work, so only countdown buttons are forced open.
      const forced = gate && !track.up && gate.el.isConnected && unlock(gate);
      end(forced ? 'button unlocked, but this site may still refuse' : '');
    };
    later(check, 120);
  }

  // ----------------------------------------------------------------- watcher
  const tracks = new WeakMap();
  const BAR_IGNORE = /slider|carousel|swiper|upload|player|volume|seek|scroll|rating|skill|wizard|toast/i;

  /** Numbers in a label. "01:20" and "1 min 20 sec" become 80. */
  function numbersIn(text) {
    const flat = text
      .replace(/(?:(\d{1,2}):)?(\d{1,2})\s*:\s*(\d{2})(?!\d)/g, (_, h, m, s) => ` ${(h || 0) * 3600 + m * 60 + +s} `)
      .replace(/(\d{1,2})\s*m(?:in(?:ute)?s?)?\b\D{0,8}?(\d{1,2})\s*s(?:ec(?:ond)?s?)?\b/gi, (_, m, s) => ` ${m * 60 + +s} `);
    return (flat.match(/\d+(?:\.\d+)?/g) || []).map(Number);
  }

  function readText(el) {
    if (/^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT|TITLE|HEAD)$/.test(el.tagName) || el.isContentEditable || isOurs(el)) return;
    const text = shortText(el, 160);
    if (!text) {
      const known = tracks.get(el);
      if (known && text === '') known.value = 0;
      return;
    }
    const nums = numbersIn(text);
    if (!nums.length || nums.length > 5) return;

    const track = tracks.get(el) || { el, up: false, bar: false, samples: [], nums: null, slot: -1, value: NaN, done: false };
    tracks.set(el, track);
    const before = track.nums;
    track.nums = nums;
    track.up = /\d\s*%/.test(text);
    if (!before || before.length !== nums.length) {
      track.samples = [];
      if (nums.length === 1) sample(track, 0);
      return;
    }
    // "Step 2 of 3, wait 5 seconds": the timer is the one number that moves.
    const moved = nums.map((n, i) => (n === before[i] ? -1 : i)).filter((i) => i >= 0);
    if (moved.length === 1) sample(track, moved[0], before[moved[0]]);
  }

  function sample(track, slot, previous) {
    const at = realPerf();
    if (slot !== track.slot) {
      track.slot = slot;
      track.samples = previous === undefined || !track.seen ? [] : [{ at: track.seen, value: previous }];
    }
    track.seen = at;
    addSample(track, track.nums[slot], at);
  }

  function addSample(track, value, at) {
    const list = track.samples;
    const last = list[list.length - 1];
    if (last && last.value === value) return;
    if (last && (track.up ? value < last.value : value > last.value)) {
      list.length = 0;                                 // restarted: a new wait
      track.done = false;
    }
    track.value = value;
    list.push({ at, value });
    if (list.length > 6) list.shift();
    if (!track.done) evaluate(track);
  }

  function evaluate(track) {
    const list = track.samples;
    if (list.length < 2) return;
    const first = list[0];
    const last = list[list.length - 1];
    const seconds = (last.at - first.at) / 1000;
    const rate = Math.abs(last.value - first.value) / seconds;

    if (track.up) {
      const left = (100 - last.value) / rate;
      if (list.length >= 4 && seconds >= 1 && last.value <= 100 && rate <= 50 && left <= 600) skip(track, left);
      return;
    }
    if (last.value <= 1 || last.value > MAX_WAIT || rate < 0.5 || rate > 2.2) return;
    const steady = list.every((s, i) => i === 0 || list[i - 1].value - s.value <= 3);
    // Two readings suffice when the page plainly says it is a wait.
    const verdict = list.length === 2 && judge(track.el);
    const sure = list.length >= 3 || (verdict && verdict.waiting && seconds >= 0.7);
    if (steady && sure) skip(track, last.value);
  }

  function readBar(el) {
    if (isOurs(el)) return;
    let value = null;
    if (el.tagName === 'PROGRESS') value = (el.value / el.max) * 100;
    else if (el.hasAttribute('aria-valuenow')) value = (Number(el.getAttribute('aria-valuenow')) / (Number(el.getAttribute('aria-valuemax')) || 100)) * 100;
    else if (/%$/.test(el.style ? el.style.width : '')) value = parseFloat(el.style.width);
    if (value === null || !Number.isFinite(value)) return;
    let track = tracks.get(el);
    if (!track) {
      if (BAR_IGNORE.test(namesOf(el)) || (el.parentElement && BAR_IGNORE.test(namesOf(el.parentElement)))) return;
      track = { el, up: true, bar: true, samples: [], value, done: false };
      tracks.set(el, track);
    }
    if (track.bar) addSample(track, value, realPerf());
  }

  let windowStart = realPerf();
  let windowCount = 0;
  const observer = new MutationObserver((records) => {
    // Rest for 30 seconds on pages that change constantly (feeds, games).
    if (realPerf() - windowStart > 5000) { windowStart = realPerf(); windowCount = 0; }
    windowCount += records.length;
    if (windowCount > 5000 && !busy) {
      observer.disconnect();
      windowCount = 0;
      later(watch, 30000);
      return;
    }
    const seen = new Set();
    let relevant = false;
    for (const record of records.slice(0, 300)) {
      const el = record.type === 'characterData' ? record.target.parentElement : record.target;
      if (!el || el.nodeType !== 1 || isOurs(el)) continue;
      if (![...record.addedNodes, ...record.removedNodes].some((n) => n === toastBox || finder.owns(n))) relevant = true;
      if (seen.has(el)) continue;
      seen.add(el);
      if (record.type === 'attributes') readBar(el);
      else readText(el);
    }
    if (relevant) finder.queue(700);
  });
  function watch() {
    observer.observe(document, {
      subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: ['style', 'value', 'aria-valuenow'],
    });
  }

  // ------------------------------------------------------------------ finder
  const finder = (() => {
    const FILE = /\.(zip|rar|7z|exe|msi|dmg|pkg|deb|apk|iso|pdf|epub|docx?|xlsx?|mp[34]|mkv|torrent|tar|gz)$/i;
    const SAYS_DOWNLOAD = /download|get (the |your )?(file|link)|descargar|t[ée]l[ée]charger|herunterladen|baixar|scarica/i;
    const BAIT = /sponsor|advert|survey|claim your|congratulations|play now|watch now|\bvpn\b|driver update|cleaner|subscribe/i;
    const AD_BOX = /(^|[\s_-])(ads?|advert\w*|adsbygoogle|sponsor\w*|banner|promo\w*|taboola|outbrain)([\s_-]|$)/i;
    const AD_HOST = /(^|\.)(doubleclick\.net|googlesyndication\.com|googleadservices\.com|taboola\.com|outbrain\.com|mgid\.com|propellerads\.com|popads\.net|exoclick\.com|adsterra\.com|adf\.ly|linkvertise\.com|ouo\.io|shorte\.st)$/i;
    const TRACKED = /[?&](utm_\w+|aff\w*|clickid|subid|zoneid|offer_id)=/i;
    const MAX_RUNS = 60;

    let ring = null;
    let target = null;
    let timer = 0;
    let runs = 0;
    let following = false;

    const baseDomain = (name) => {
      const parts = name.split('.');
      const short = parts.length > 2 && parts[parts.length - 1].length === 2 && parts[parts.length - 2].length <= 3;
      return parts.slice(short ? -3 : -2).join('.');
    };

    function assess(el) {
      if (isOurs(el)) return null;
      const label = labelOf(el);
      let url = null;
      if (el.tagName === 'A' && el.getAttribute('href')) {
        try { url = new URL(el.getAttribute('href'), location.href); } catch (_) { /* malformed link */ }
      }
      const file = !!url && FILE.test(url.pathname);
      const direct = file || el.hasAttribute('download');
      if (!direct && !SAYS_DOWNLOAD.test(label)) return null;
      if (!isVisible(el)) return null;
      const local = !url || !url.hostname || baseDomain(url.hostname) === baseDomain(host);

      let bait = 0;
      if (url && AD_HOST.test(url.hostname)) bait += 100;
      if (/\bsponsored\b/i.test(el.getAttribute('rel') || '')) bait += 60;
      for (let node = el, i = 0; node && node !== document.body && i < 7; node = node.parentElement, i++) {
        if (node.tagName === 'INS' || AD_BOX.test(namesOf(node))) { bait += 60; break; }
      }
      if (BAIT.test(label)) bait += 40;
      if (!local && !direct) bait += TRACKED.test(url.href) ? 60 : 30;

      const real = (file ? 40 : 0) + (el.hasAttribute('download') ? 30 : 0)
        + (SAYS_DOWNLOAD.test(label) ? 20 : 0) + (local ? 20 : 0) - (lockOf(el, null) ? 30 : 0);
      return { el, decoy: bait >= 60, score: real - bait };
    }

    function place() {
      if (!target) { following = false; return; }
      if (!isVisible(target)) { clear(); following = false; return; }
      const box = target.getBoundingClientRect();
      ring.style.left = `${box.left - 6}px`;
      ring.style.top = `${box.top - 6}px`;
      ring.style.width = `${box.width + 12}px`;
      ring.style.height = `${box.height + 12}px`;
      later(place, 150);
    }

    function clear() {
      target = null;
      if (ring) ring.remove();
    }

    function show(el) {
      if (el === target) return;
      if (!ring) {
        ring = document.createElement('div');
        ring.setAttribute(MARK, '');
        ring.style.cssText = 'position:fixed;box-sizing:border-box;z-index:2147483646;pointer-events:none;'
          + 'border:3px solid #0a9396;border-radius:10px;box-shadow:0 0 0 4px rgba(10,147,150,.25)';
        const tag = document.createElement('span');
        tag.textContent = 'Likely real download';
        tag.style.cssText = 'position:absolute;left:0;top:100%;margin-top:6px;padding:4px 8px;border-radius:6px;'
          + 'background:#0a6e70;color:#fff;font:600 12px/1.2 system-ui,sans-serif;white-space:nowrap';
        ring.appendChild(tag);
      }
      target = el;
      document.documentElement.appendChild(ring);
      if (!following) { following = true; place(); }
    }

    function run() {
      timer = 0;
      runs++;
      const found = [...document.querySelectorAll(CONTROLS)].slice(0, 3000).map(assess).filter(Boolean);
      const best = found.filter((c) => !c.decoy).sort((a, b) => b.score - a.score)[0];
      // Stay silent on honest pages: a ring only helps when a decoy exists.
      if (best && best.score >= 40 && found.some((c) => c.decoy)) show(best.el);
      else clear();
    }

    return {
      owns: (node) => node === ring,
      queue(ms) {
        if (!settings.finder || timer || runs >= MAX_RUNS) return;
        timer = later(run, ms);
      },
    };
  })();

  watch();
  document.addEventListener('DOMContentLoaded', () => finder.queue(800));
})();
