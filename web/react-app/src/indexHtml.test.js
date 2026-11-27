import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { translate } from './i18n';

const publicFolder = path.join(__dirname, '..', 'public');
const html = readFileSync(path.join(publicFolder, 'index.html'), 'utf8');
const page = new DOMParser().parseFromString(html, 'text/html');
const manifest = JSON.parse(readFileSync(path.join(publicFolder, 'manifest.json'), 'utf8'));
const tokens = readFileSync(path.join(__dirname, 'design', 'tokens.css'), 'utf8');
const background = /--bg:\s*(#[0-9A-Fa-f]{6})/.exec(tokens)[1];

// One name everywhere, the one the page gives itself once it runs: a tab
// title that changes while loading reads as two sites. The name has no
// "Zcash" in it: the trademark policy keeps that word out of product names.
test('the page and the installed app carry the name and the colour of the site', () => {
  expect(page.title).toBe(translate('en', 'title'));
  expect(page.title).toBe('Paper Wallet');
  expect(manifest.name).toBe('Paper Wallet');
  expect(manifest.short_name).toBe('Paper Wallet');
  expect(page.querySelector('meta[name="theme-color"]').getAttribute('content')).toBe(background);
  expect(manifest.theme_color).toBe(background);
  expect(manifest.background_color).toBe(background);
});

test('every icon the page and the manifest name is a file of the site', () => {
  const fromPage = Array.from(page.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]')).map(
    (link) => link.getAttribute('href').replace('%PUBLIC_URL%/', '')
  );
  const named = [...fromPage, ...manifest.icons.map((icon) => icon.src)];
  expect(named.length).toBeGreaterThanOrEqual(5);
  for (const name of named) {
    expect([name, /^[a-z0-9.-]+$/.test(name) && existsSync(path.join(publicFolder, name))]).toEqual([name, true]);
  }
});

test('the page shell loads nothing from another site', () => {
  for (const node of page.querySelectorAll('[href], [src]')) {
    const address = node.getAttribute('href') || node.getAttribute('src');
    expect([address, address.startsWith('%PUBLIC_URL%/')]).toEqual([address, true]);
  }
  expect(page.querySelectorAll('script, style, [style]')).toHaveLength(0);
});

// A browser that translates a page sends its text to a translation service.
// With the recovery phrase on screen, that text includes the 24 words.
test('the page asks browsers not to translate it', () => {
  expect(page.documentElement.getAttribute('translate')).toBe('no');
  expect(page.querySelector('meta[name="google"]')?.getAttribute('content')).toBe('notranslate');
});
