import { readFile } from 'node:fs/promises';

const site = 'https://gta6pcwatch.com/';
const checkedDate = '2026-12-02';
const types = new Set(['official', 'check', 'unverified']);
const dateLabel = new Intl.DateTimeFormat('en-US', {
  month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
});

const faq = [
  [
    "When does GTA 6 come out on PC?",
    "Rockstar’s official product page gives no PC release date.",
    "/gta-6-steam",
    "GTA 6 Steam status"
  ],
  [
    "Did GTA 6 come out on PC at the same time as consoles?",
    "The official November 19 launch lists PS5 and Xbox Series X|S only.",
    "/gta-6-steam",
    "GTA 6 platform and Steam status"
  ],
  [
    "Can I preorder GTA 6 now?",
    "The console game is on sale, and the official pages checked show no PC preorder.",
    "/gta-6-pre-order-pc",
    "GTA 6 PC preorder status"
  ],
  [
    "How much will GTA 6 cost on PC?",
    "The official sources checked list no PC edition price.",
    "/gta-6-price",
    "GTA 6 price"
  ],
  [
    "Can my PC run GTA 6?",
    "Rockstar has published no PC system requirements in the sources checked, so there is no official hardware threshold to compare.",
    "/gta-6-pc-requirements",
    "GTA 6 PC requirements"
  ],
  [
    "Will I need a subscription for GTA 6 Online?",
    "The platform subscription pages checked contain no GTA VI-specific online terms.",
    "/gta-6-online",
    "GTA 6 Online"
  ]
];

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function validDate(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return false;
  const parsed = new Date(date);
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().startsWith(date);
}

function dateTag(date) {
  return `<time datetime="${date}">${dateLabel.format(new Date(date))}</time>`;
}

function replaceMarker(html, name, value) {
  const marker = `<!-- tracker-${name} -->`;
  if (html.split(marker).length !== 2) throw new Error(`Expected one ${marker}`);
  return html.replace(marker, () => value);
}

function entryItem(entry) {
  const label = entry.type === 'unverified' ? 'Unverified report'
    : entry.type === 'check' ? 'Site check' : 'Official announcement';
  const related = entry.related
    ? ` · <a href="${escapeHtml(entry.related.href)}">${escapeHtml(entry.related.label)}</a>` : '';
  return `<li>${dateTag(entry.date)} · ${label} · <strong>${escapeHtml(entry.title)}</strong>. ${escapeHtml(entry.fact)} <a href="${escapeHtml(entry.source)}">Source</a> · <a href="/sources-checked#${entry.anchor}">Check record</a>${related}</li>`;
}

function scopeRecord(entry) {
  const result = entry.type === 'unverified' ? 'Unverified report. ' : '';
  const checkDate = entry.checkedOn ? dateTag(entry.checkedOn) : 'Not recorded';
  return `<tr id="${entry.anchor}"><td>${checkDate}</td><td><a href="${escapeHtml(entry.source)}">${escapeHtml(entry.title)}</a></td><td>Entry dated ${dateTag(entry.date)}</td><td>${result}${escapeHtml(entry.fact)}</td></tr>`;
}

export async function makeTracker() {
  const entries = JSON.parse(await readFile('data/tracker-entries.json', 'utf8'));
  if (!Array.isArray(entries) || entries.length === 0) throw new Error('No tracker entries');
  const anchors = new Set();
  for (const entry of entries) {
    const { date, title, fact, source, anchor, type, checkedOn } = entry;
    if (!validDate(date) || (checkedOn !== undefined && !validDate(checkedOn))
      || typeof title !== 'string' || !title.trim() || typeof fact !== 'string' || !fact.trim()
      || !types.has(type) || !/^tracker-[a-z0-9-]+$/.test(anchor ?? '')
      || anchors.has(anchor) || typeof source !== 'string' || new URL(source).protocol !== 'https:') {
      throw new Error(`Invalid or duplicate tracker entry: ${anchor ?? title}`);
    }
    if (entry.related !== undefined) {
      const { href, label } = entry.related ?? {};
      if (typeof href !== 'string' || !/^\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(href)
        || typeof label !== 'string' || !label.trim()) {
        throw new Error(`Invalid tracker related link: ${anchor}`);
      }
    }
    anchors.add(anchor);
  }
  entries.sort((a, b) => b.date.localeCompare(a.date));
  const lastmod = [checkedDate, ...entries.map(entry => entry.checkedOn ?? entry.date)].sort().at(-1);
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': site + '#website', url: site, name: 'GTA 6 PC Watch', inLanguage: 'en' },
      {
        '@type': 'FAQPage', '@id': site + '#faq', url: site, isPartOf: { '@id': site + '#website' },
        mainEntity: faq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })),
      },
    ],
  };
  const faqHtml = faq.map(([question, answer, url, label]) =>
    `<h3>${escapeHtml(question)}</h3>\n<p>${escapeHtml(answer)} <a href="${url}">${escapeHtml(label)}</a></p>`).join('\n');
  return {
    home(html) {
      html = html.replace(/(<meta name="page-lastmod" content=")(\d{4}-\d{2}-\d{2})(")/, (_, start, authoredDate, end) => start + [authoredDate, lastmod].sort().at(-1) + end);
      html = replaceMarker(html, 'schema', `<script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`);
      html = replaceMarker(html, 'faq', faqHtml);
      html = replaceMarker(html, 'timeline', entries.filter(e => e.type !== 'unverified').map(entryItem).join('\n'));
      return replaceMarker(html, 'unverified', entries.filter(e => e.type === 'unverified').map(entryItem).join('\n'));
    },
    records(html) {
      const section = `<section class="details" aria-labelledby="tracker-checks">
        <h2 id="tracker-checks">Homepage tracker checks</h2>
        <p>Return to the <a href="/">GTA 6 PC release tracker</a>.</p>
        <table>
          <caption>Sources used for the homepage timeline and separately labeled reports</caption>
          <thead><tr><th scope="col">Date checked</th><th scope="col">Page checked</th><th scope="col">Scope</th><th scope="col">Result</th></tr></thead>
          <tbody>${entries.map(scopeRecord).join('\n')}</tbody>
        </table>
      </section>`;
      return replaceMarker(html, 'records', section);
    },
  };
}

