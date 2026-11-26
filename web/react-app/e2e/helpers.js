// What the end-to-end tests share: making a wallet with the pointer, and
// reading the sheet.
const { expect } = require('@playwright/test');

// Moves the pointer until the entropy collector is satisfied and the first
// wallet is on the page.
async function generateWallet(page, shift = 0, path = '/') {
  await page.goto(path);
  await moveUntilWallet(page, shift);
}

// The part of generateWallet that needs no network: the page is already open.
async function moveUntilWallet(page, shift = 0) {
  await expect(page.getByText('Move your mouse to gather entropy')).toBeVisible();

  const addButton = page.getByRole('button', { name: 'Add New Wallet' });
  for (let lap = 0; lap < 40 && !(await addButton.isVisible()); lap++) {
    await page.mouse.move(200 + shift + ((lap * 137) % 800), 150 + ((lap * 91) % 500), {
      steps: 40,
    });
  }
  await expect(addButton).toBeVisible();
}

// The sheet is on the page and has been scaled to the width it has.
async function waitForSheet(page) {
  await expect(page.locator('.sheet').first()).toBeVisible();
  await page.waitForFunction(() => {
    const frame = document.querySelector('.sheet-frame');
    return frame && frame.style.getPropertyValue('--sheet-scale') !== '';
  });
}

// Runs in the page: the words the first sheet holds right now, in order.
// Empty while the phrase is hidden.
const wordsOnSheet = () =>
  Array.from(document.querySelectorAll('.sheet')[0].querySelectorAll('.words .w-real'))
    .map((node) => node.textContent)
    .filter(Boolean);

// Runs in the page: whether the viewing key QR is anywhere in it.
const viewingKeyOnPage = () =>
  document.querySelectorAll('.sheet .vk-qr svg:not(.vk-mask)').length > 0;

// How many pages a PDF has, read from its page objects.
const pdfPageCount = (buffer) => (buffer.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;

module.exports = {
  generateWallet,
  moveUntilWallet,
  pdfPageCount,
  viewingKeyOnPage,
  waitForSheet,
  wordsOnSheet,
};
