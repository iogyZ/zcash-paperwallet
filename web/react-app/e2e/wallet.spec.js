const { test, expect } = require('@playwright/test');
const { ORIGIN } = require('./origin');
const { generateWallet, moveUntilWallet, waitForSheet, wordsOnSheet } = require('./helpers');

const WORD_LIST = /^([a-z]+ ){23}[a-z]+$/;

test('generating a wallet makes no network request off the site', async ({ page }) => {
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));

  await generateWallet(page);
  await waitForSheet(page);

  expect(requests.length).toBeGreaterThan(0);
  expect(requests.filter((url) => !url.startsWith(ORIGIN))).toEqual([]);
});

test('the wallet never reaches the browser console', async ({ page }) => {
  const lines = [];
  page.on('console', (message) => lines.push(message.text()));

  await generateWallet(page);
  await page.getByLabel('Text only').check();

  // Learn the secrets of this wallet, then make sure no console line has them.
  await page.getByRole('button', { name: 'Show recovery phrase' }).click();
  const texts = await page.locator('.wallet-card .text-content').allInnerTexts();
  const seed = texts.find((text) => WORD_LIST.test(text.trim())).trim();
  const ufvk = texts.find((text) => text.trim().startsWith('uview1')).trim();
  expect(seed.split(' ')).toHaveLength(24);

  await page.getByRole('button', { name: 'Add New Wallet' }).click();

  const leaks = lines.filter((line) => line.includes(seed) || line.includes(ufvk));
  expect(leaks).toEqual([]);
  expect(lines.filter((line) => /uview1|"seed"/.test(line))).toEqual([]);
});

test('text mode shows the recovery phrase only on request or in print', async ({ page }) => {
  await generateWallet(page);
  await page.getByLabel('Text only').check();

  const phraseOnPage = () =>
    Array.from(document.querySelectorAll('.wallet-card p')).some((p) =>
      /^([a-z]+ ){23}[a-z]+$/.test(p.textContent.trim())
    );

  expect(await page.evaluate(phraseOnPage)).toBe(false);
  await expect(page.getByText('Hidden on screen.')).toBeVisible();

  await page.getByRole('button', { name: 'Show recovery phrase' }).click();
  expect(await page.evaluate(phraseOnPage)).toBe(true);
  await page.getByRole('button', { name: 'Hide recovery phrase' }).click();
  expect(await page.evaluate(phraseOnPage)).toBe(false);

  // Print: the phrase must be in the DOM by the time beforeprint returns.
  const duringPrint = await page.evaluate((check) => {
    window.dispatchEvent(new Event('beforeprint'));
    // eslint-disable-next-line no-eval
    return eval(`(${check})()`);
  }, phraseOnPage.toString());
  expect(duringPrint).toBe(true);

  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect.poll(() => page.evaluate(phraseOnPage)).toBe(false);
});

test('the sheet holds the recovery phrase only on request or in print', async ({ page }) => {
  await generateWallet(page);
  await waitForSheet(page);

  expect(await page.evaluate(wordsOnSheet)).toEqual([]);

  await page.getByRole('button', { name: 'Show recovery phrase' }).click();
  const words = await page.evaluate(wordsOnSheet);
  expect(words).toHaveLength(24);
  for (const word of words) expect(word).toMatch(/^[a-z]+$/);

  await page.getByRole('button', { name: 'Hide recovery phrase' }).click();
  expect(await page.evaluate(wordsOnSheet)).toEqual([]);

  // Print: the words must be in the sheet by the time beforeprint returns.
  const duringPrint = await page.evaluate((source) => {
    window.dispatchEvent(new Event('beforeprint'));
    // eslint-disable-next-line no-eval
    return eval(`(${source})()`);
  }, wordsOnSheet.toString());
  expect(duringPrint).toEqual(words);

  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect.poll(() => page.evaluate(wordsOnSheet)).toEqual([]);
});

test('a real print job fires the events the page relies on', async ({ page }) => {
  await generateWallet(page);
  await waitForSheet(page);

  await page.evaluate(() => {
    window.__printEvents = [];
    window.addEventListener('beforeprint', () => window.__printEvents.push('before'));
    window.addEventListener('afterprint', () => window.__printEvents.push('after'));
  });
  await page.pdf();

  expect(await page.evaluate(() => window.__printEvents)).toEqual(['before', 'after']);
});

test('adding a wallet with the phrase showing hides every phrase', async ({ page }) => {
  await generateWallet(page);
  await page.getByLabel('Text only').check();

  const hidden = page.getByText('Hidden on screen.');
  await page.getByRole('button', { name: 'Show recovery phrase' }).click();
  await expect(hidden).toHaveCount(0);

  // The new wallet has a phrase nobody asked to see.
  await page.getByRole('button', { name: 'Add New Wallet' }).click();
  await expect(hidden).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Show recovery phrase' })).toBeVisible();
});

test('the phrase can be hidden when a print job never reports its end', async ({ page }) => {
  await generateWallet(page);
  await page.getByLabel('Text only').check();

  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(page.getByText('Hidden on screen.')).toHaveCount(0);

  await page.getByRole('button', { name: 'Hide recovery phrase' }).click();
  await expect(page.getByText('Hidden on screen.')).toHaveCount(1);
});

// With the browser's random source pinned, the pointer path is the only
// thing left that can make two wallets differ. If the collected bytes do not
// reach the WASM, both wallets come out the same.
test('the pointer path reaches the wallet', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Crypto.prototype, 'getRandomValues', {
      value: (array) => {
        array.fill(0);
        return array;
      },
    });
  });

  const addressFor = async (shift) => {
    await generateWallet(page, shift);
    await page.getByLabel('Text only').check();
    return page.evaluate(() => document.body.textContent.match(/u1[0-9a-z]{60,}/)[0]);
  };

  const first = await addressFor(0);
  const second = await addressFor(61);

  expect(first).toMatch(/^u1/);
  expect(second).not.toBe(first);
});

test('a real print job has the phrase on the page for the snapshot, and not after', async ({ page }) => {
  await generateWallet(page);
  await page.getByLabel('Text only').check();

  // Registered after the page's own beforeprint listener, so it runs after
  // it: this is the state the browser snapshots for the printed page.
  await page.evaluate(() => {
    const phraseOnPage = () =>
      Array.from(document.querySelectorAll('.wallet-card p')).some((p) =>
        /^([a-z]+ ){23}[a-z]+$/.test(p.textContent.trim())
      );
    window.__phraseOnPage = phraseOnPage;
    window.addEventListener('beforeprint', () => {
      window.__phraseAtSnapshot = phraseOnPage();
    });
  });

  await page.pdf({ format: 'A4' });

  expect(await page.evaluate(() => window.__phraseAtSnapshot)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__phraseOnPage())).toBe(false);
});

test('the Print button shows nothing where printing does nothing', async ({ page }) => {
  await generateWallet(page);
  await page.getByLabel('Text only').check();

  // An in-app browser: window.print exists and does nothing.
  await page.evaluate(() => { window.print = () => {}; });
  await page.getByRole('button', { name: 'Print' }).click();

  await expect(page.getByText('Hidden on screen.')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Show recovery phrase' })).toBeVisible();
});

// Someone careful goes offline before generating. The sheet is drawn from
// what the page already holds: no image, no font and no code is fetched.
test('a wallet made after going offline gets its whole sheet', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const later = [];
  page.on('request', (request) => later.push(request.url()));

  await context.setOffline(true);

  await moveUntilWallet(page);
  await waitForSheet(page);

  await expect(page.locator('.sheet .rosette path')).toHaveCount(6);
  await expect(page.getByRole('img', { name: 'QR code of the address' })).toBeVisible();
  await page.getByRole('button', { name: 'Show recovery phrase' }).click();
  expect(await page.evaluate(wordsOnSheet)).toHaveLength(24);
  // The words are set in the site's own typeface, not in a fallback.
  const family = await page.locator('.sheet .words .w-real').first().evaluate(async (node) => {
    await document.fonts.ready;
    return document.fonts.check(getComputedStyle(node).font) && getComputedStyle(node).fontFamily;
  });
  expect(family).toMatch(/^"?Sora"?/);
  expect(later).toEqual([]);
});

// Rule of the site: nothing is requested once the page is open. The trail
// dot used to be fetched on the first pointer move.
test('making a wallet asks the network for nothing once the page is open', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  const requests = [];
  page.on('request', (request) => requests.push(request.url()));

  await moveUntilWallet(page);
  await waitForSheet(page);
  await page.getByRole('button', { name: 'Add New Wallet' }).click();
  await page.getByLabel('Text only').check();
  await expect(page.locator('.wallet-card')).toHaveCount(2);

  expect(requests).toEqual([]);
});

test('the pointer trail is drawn without the network', async ({ page, context }) => {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await context.setOffline(true);

  await page.mouse.move(300, 300, { steps: 10 });
  const dot = page.locator('.trail-dot').first();
  await expect(dot).toBeAttached();
  expect(await dot.evaluate((node) => getComputedStyle(node).backgroundImage)).toMatch(/^url\("data:image\/png/);
});

// The page used to stay on "Loading..." for good when the generator failed.
test('a generator that does not load is reported, not waited for', async ({ page }) => {
  await page.route('**/*.wasm', (route) => route.abort());
  await page.goto('/');

  await expect(page.getByRole('alert')).toContainText('The wallet generator did not load');
  await expect(page.getByText('Loading...')).toHaveCount(0);
  await expect(page.getByText('Move your mouse to gather entropy')).toHaveCount(0);
});
