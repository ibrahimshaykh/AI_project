// LinkedIn job pages: reads the open job, checks it on this computer and puts a verdict badge after
// the title. Nothing is sent anywhere. Content scripts cannot be ES modules, so the shared code is
// loaded with import(). On any error the badge is removed and nothing is logged.
(() => {
  const WAIT = 250; // quiet time before reading the page
  const MAX_WAIT = 1000; // a page that never goes quiet is still read about this often
  const TONES = { 'Likely scam': 'scam', 'Looks real': 'real' };

  let loading;
  let failures = 0;
  let badge;
  let shownText;
  let checked; // job id, title and description last judged; kept while the badge is away
  let heading; // the title element beside the badge, and its text at that time
  let timer;
  let waitingSince;
  let latest = 0;

  function load() {
    loading ??= (async () => {
      const url = (path) => chrome.runtime.getURL(path);
      const [selectors, { createChecker }, { renderResult }, { NAME }, model] = await Promise.all([
        import(url('content/selectors.js')),
        import(url('core/check.js')),
        import(url('ui/result.js')),
        import(url('core/brand.js')),
        fetch(url('core/model.json')).then((response) => response.json()), // packaged file
      ]);
      return { ...selectors, check: createChecker(model).check, renderResult, NAME, url };
    })().catch((error) => {
      failures += 1;
      if (failures < 3) loading = undefined; // after that the failed load is kept: no more tries
      throw error;
    });
    return loading;
  }

  // The badge and its panel live in a shadow root, so page and extension styles stay apart.
  function createBadge({ NAME, url, renderResult }) {
    const make = (tag, attributes = {}, text = '') => {
      const element = document.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      element.textContent = text;
      return element;
    };
    const host = make('scamshield-badge');
    const root = host.attachShadow({ mode: 'open' });
    const button = make('button', { type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false' });
    // a popover is drawn above the whole page, so no LinkedIn box can clip it
    const panel = make('div', { class: 'ss-panel', popover: 'manual', role: 'dialog', 'aria-label': `${NAME} result` });
    const closeButton = make('button', { type: 'button', class: 'ss-close' }, 'Close');
    const body = make('div');
    panel.append(closeButton, body);
    for (const path of ['ui/result.css', 'content/badge.css']) {
      root.append(make('link', { rel: 'stylesheet', href: url(path) }));
    }
    root.append(button, panel);

    const isOpen = () => panel.matches(':popover-open');
    const setOpen = (open) => {
      if (open !== isOpen()) panel.togglePopover();
      button.setAttribute('aria-expanded', String(open));
    };
    const dismiss = () => {
      setOpen(false);
      button.focus();
    };
    button.addEventListener('click', () => {
      setOpen(!isOpen());
      if (isOpen()) closeButton.focus();
    });
    closeButton.addEventListener('click', dismiss);
    // The title can be inside a link or a clickable card.
    host.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
    });

    return {
      host,
      show(result) {
        button.className = `ss-badge ss-${TONES[result.verdict] ?? 'unclear'}`;
        button.textContent = `${NAME}: ${result.verdict}`;
        renderResult(body, result);
      },
      place(title) {
        if (host.isConnected && host.parentNode === title.parentNode) return;
        setOpen(false); // moving the badge closes the popover
        title.after(host);
      },
      escape(event) {
        if (!isOpen()) return;
        if (!event.composedPath().includes(host)) return setOpen(false);
        // the focus is in the panel: this Escape is ours, not LinkedIn's
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      },
    };
  }

  const jobId = () => new URLSearchParams(location.search).get('currentJobId')
    ?? location.pathname.match(/^\/jobs\/view\/(?:[^/]*-)?(\d+)/)?.[1] ?? '';

  // LinkedIn can add the id of the open job late, so a missing id is not a different one.
  const otherJob = (id) => Boolean(id && checked.id && id !== checked.id);

  function remove() {
    badge?.host.remove();
    badge = undefined;
    shownText = undefined;
  }

  async function run() {
    waitingSince = undefined;
    const id = ++latest;
    try {
      // The script runs on all of linkedin.com (LinkedIn changes pages without reloading), but only
      // jobs pages are read; the model is not even loaded elsewhere.
      if (!location.pathname.startsWith('/jobs/')) return remove();
      const tools = await load();
      if (id !== latest) return; // a newer run does the work
      const posting = location.pathname.startsWith('/jobs/') ? tools.readPosting(document) : null;
      if (!posting) return remove();
      const job = jobId();
      // The title can change before the description does. A new job beside the old description is
      // not judged: no badge until the description changes (a repost with the same one stays blank).
      if (checked && posting.description === checked.description
        && (otherJob(job) || posting.title !== checked.title)) return remove();
      const text = [posting.title, posting.company, posting.description].join('\n');
      if (!badge || text !== shownText) {
        const result = tools.check(text);
        badge ??= createBadge(tools);
        badge.show(result);
        shownText = text;
      }
      checked = { id: job || (checked?.description === posting.description ? checked.id : ''), title: posting.title, description: posting.description };
      const element = tools.findElement(document, 'title');
      heading = { element, text: element.textContent };
      badge.place(element);
      badge.host.hidden = false;
    } catch {
      remove();
    }
  }

  function schedule() {
    // Hide a badge that may belong to another job at once; the run decides what comes next.
    if (badge && (otherJob(jobId()) || !heading.element.isConnected
      || heading.element.textContent !== heading.text)) badge.host.hidden = true;
    waitingSince ??= Date.now();
    if (Date.now() - waitingSince >= MAX_WAIT) return; // stop postponing; the pending run fires
    clearTimeout(timer);
    timer = setTimeout(run, WAIT);
  }

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') badge?.escape(event);
  }, true);
  new MutationObserver(schedule).observe(document.documentElement,
    { childList: true, subtree: true, characterData: true });
  schedule();
})();
