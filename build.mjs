import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { makeTracker } from './tracker.mjs';

const site = 'https://gta6pcwatch.com';
const pages = 'src/pages';
const output = 'dist';
const navigation = (await readFile('src/partials/site-nav.html', 'utf8')).trim();
const styleVersion = createHash('sha256').update(await readFile('src/static/site.css')).digest('hex').slice(0, 12);

async function collectPages(directory, prefix = '') {
  const entries = await readdir(directory, { withFileTypes: true });
  const paths = await Promise.all(entries.map(async (entry) => {
    const relativePath = prefix + entry.name;
    if (entry.isDirectory()) return collectPages(join(directory, entry.name), relativePath + '/');
    return entry.name.endsWith('.html') ? [relativePath] : [];
  }));
  return paths.flat().sort();
}

function xml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const tracker = await makeTracker();
const urls = [];
const renderedPages = [];
for (const path of await collectPages(pages)) {
  let html = await readFile(join(pages, path), 'utf8');
  if (path === 'index.html') html = tracker.home(html);
  if (path === 'sources-checked.html') html = tracker.records(html);
  const lastmod = html.match(/<meta name="page-lastmod" content="(\d{4}-\d{2}-\d{2})">/)?.[1];
  if (!lastmod) throw new Error('Missing page-lastmod in ' + path);
  const route = '/' + path.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '').replace(/\/$/, '');
  const url = site + encodeURI(route);
  const currentNavigation = navigation.replaceAll(
    'href="' + route + '"', 'href="' + route + '" aria-current="page"');
  if (!html.includes('</header>')) throw new Error('Missing header in ' + path);
  renderedPages.push({ path, html: html.replace('</header>', '\n' + currentNavigation + '\n  </header>')
    .replace('href="/site.css"', 'href="/site.css?v=' + styleVersion + '"') });
  urls.push('  <url><loc>' + xml(url) + '</loc><lastmod>' + lastmod + '</lastmod></url>');
}

if (!urls.length) throw new Error('No pages found');
await rm(output, { force: true, recursive: true });
await mkdir(output, { recursive: true });
await cp(pages, output, { recursive: true });
for (const page of renderedPages) await writeFile(join(output, page.path), page.html);
await cp('src/static', output, { recursive: true });
await writeFile(join(output, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: ' + site + '/sitemap.xml\n');
await writeFile(join(output, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.join('\n') + '\n</urlset>\n');
