// Page behaviour that doesn't need 3D: header, download link, the budgets legend.
// The 3D models load afterwards; if they can't, the page is complete without them.

const REPO = 'vidovicjan/budget';

/** The example month shown in the Budgets section (model and legend). Colours are the app's default categories. */
const MONTH = [
  { name: 'Housing', color: '#1a2744', darkColor: '#c3cde6', spent: 950, limit: 950 },
  { name: 'Groceries', color: '#7186b0', spent: 412, limit: 450 },
  { name: 'Dining out', color: '#e86f56', spent: 168, limit: 150 },
  { name: 'Utilities', color: '#b3bdd3', spent: 131, limit: 160 },
  { name: 'Transport', color: '#4a5d86', spent: 96, limit: 140 },
  { name: 'Shopping', color: '#d6b98c', spent: 74, limit: 200 },
  { name: 'Subscriptions', color: '#2f6466', darkColor: '#5bb5a5', spent: 39, limit: 40 },
];

// Header gets a line once the page scrolls.
const top = document.querySelector('.top');
const onScroll = () => top.classList.toggle('scrolled', scrollY > 8);
addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Legend for the example month.
const dark = matchMedia('(prefers-color-scheme: dark)');
const legend = document.querySelector('[data-legend]');
const items = MONTH.map((c) => {
  const li = document.createElement('li');
  const sw = document.createElement('span');
  sw.className = 'sw';
  const name = document.createElement('span');
  name.textContent = c.name;
  const amt = document.createElement('span');
  amt.className = 'amt';
  if (c.spent > c.limit) {
    amt.innerHTML = `<b>${c.spent}</b> of ${c.limit} · <span class="over">over by ${c.spent - c.limit}</span>`;
  } else {
    amt.innerHTML = `<b>${c.spent}</b> of ${c.limit}`;
  }
  li.append(sw, name, amt);
  legend.append(li);
  return { li, sw, c };
});
const paintLegend = () => items.forEach(({ sw, c }) => (sw.style.background = dark.matches && c.darkColor ? c.darkColor : c.color));
paintLegend();
dark.addEventListener('change', paintLegend);
const highlight = (i) => items.forEach((x, j) => x.li.classList.toggle('on', j === i));

// Direct link to the newest installer, with its version and size. Looks through the recent releases
// rather than asking for "latest": a release's files can end up split over two entries with the same tag.
fetch(`https://api.github.com/repos/${REPO}/releases?per_page=10`)
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((releases) => {
    const release = releases.find((x) => !x.draft && !x.prerelease && x.assets?.some((a) => a.name.endsWith('.exe')));
    if (!release) return;
    const exe = release.assets.find((a) => a.name.endsWith('.exe'));
    const version = String(release.tag_name).replace(/^v/, '');
    const size = `${Math.round(exe.size / 1e6)} MB`;
    document.querySelectorAll('[data-download]').forEach((a) => (a.href = exe.browser_download_url));
    document.querySelector('[data-version]').textContent = `Version ${version} · ${size} · Windows 10 and 11. Updates install themselves.`;
    document.querySelector('[data-version-short]').textContent = `Version ${version}, ${size}`;
  })
  .catch((err) => {
    // The links already point to the releases page.
    console.warn('Latest release not available:', err);
  });

// 3D models.
const hosts = {
  hero: document.querySelector('[data-scene="hero"]'),
  donut: document.querySelector('[data-scene="donut"]'),
  copies: document.querySelector('[data-scene="copies"]'),
};
import('./scenes.js')
  .then(({ hero, donut, copies }) => {
    hero(hosts.hero);
    const setHover = donut(hosts.donut, MONTH, highlight);
    items.forEach(({ li }, i) => {
      li.addEventListener('pointerenter', () => {
        setHover(i);
        highlight(i);
      });
      li.addEventListener('pointerleave', () => {
        setHover(null);
        highlight(null);
      });
    });
    copies(hosts.copies);
  })
  .catch((err) => {
    console.warn('3D models not available:', err);
    Object.values(hosts).forEach((h) => h.classList.add('no-webgl'));
  });
