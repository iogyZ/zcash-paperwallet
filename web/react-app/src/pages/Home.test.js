import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Home from './Home';
import {
  FAKE_WALLET,
  consoleLeaks,
  spyOnConsole,
} from '../test-utils/fakeWallet';

// The real collector listens to pointer movement on window. Here a button
// stands in for "the user finished moving the mouse".
jest.mock('../components/EntropyCollector', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: ({ onEntropyCollected }) =>
      React.createElement(
        'button',
        { onClick: () => onEntropyCollected(new Uint8Array(512).fill(7)) },
        'finish collecting'
      ),
  };
});

function fakeWasm() {
  return { generate_wallet_with_salt: jest.fn(() => FAKE_WALLET) };
}

async function generateFirstWallet(wasm) {
  render(<Home wasm={wasm} />);
  await userEvent.click(screen.getByText('finish collecting'));
  await screen.findByTestId('sheet-words');
}

test('feeds the collected pointer entropy to every wallet, the first included', async () => {
  const wasm = fakeWasm();

  await generateFirstWallet(wasm);
  await userEvent.click(screen.getByText('Add New Wallet'));

  expect(wasm.generate_wallet_with_salt).toHaveBeenCalledTimes(2);
  wasm.generate_wallet_with_salt.mock.calls.forEach(([salt]) => {
    expect(salt).toBeInstanceOf(Uint8Array);
    expect(salt).toHaveLength(512);
    expect(Array.from(salt).every((byte) => byte === 7)).toBe(true);
  });
});

test('never writes the generated wallet to the console', async () => {
  const spies = spyOnConsole();

  await generateFirstWallet(fakeWasm());
  await userEvent.click(screen.getByText('Add New Wallet'));

  expect(consoleLeaks(spies)).toEqual([]);
});

const pageText = () => document.body.textContent;

test('text mode keeps the recovery phrase off the screen until asked', async () => {
  await generateFirstWallet(fakeWasm());
  await userEvent.click(screen.getByLabelText('Text only'));

  expect(pageText()).toContain(FAKE_WALLET.address);
  expect(pageText()).not.toContain(FAKE_WALLET.seed);

  await userEvent.click(screen.getByText('Show recovery phrase'));
  expect(pageText()).toContain(FAKE_WALLET.seed);

  await userEvent.click(screen.getByText('Hide recovery phrase'));
  expect(pageText()).not.toContain(FAKE_WALLET.seed);
});

test('text mode puts the phrase on the page only for the print job', async () => {
  await generateFirstWallet(fakeWasm());
  await userEvent.click(screen.getByLabelText('Text only'));

  // The browser takes the print snapshot right after beforeprint returns,
  // so the phrase has to be there with no waiting.
  fireEvent(window, new Event('beforeprint'));
  expect(pageText()).toContain(FAKE_WALLET.seed);

  fireEvent(window, new Event('afterprint'));
  expect(pageText()).not.toContain(FAKE_WALLET.seed);
});

// The words the sheet holds right now, in order. Empty while hidden.
const wordsOnSheet = () =>
  // eslint-disable-next-line testing-library/no-node-access
  Array.from(screen.getByTestId('sheet-words').querySelectorAll('.w-real')).map((node) => node.textContent);

const viewingKeyOnSheet = () => screen.queryByRole('img', { name: 'QR code of the viewing key' }) !== null;

test('the sheet hides the phrase the same way', async () => {
  await generateFirstWallet(fakeWasm());
  expect(wordsOnSheet()).toEqual([]);
  expect(pageText()).not.toContain('abandon');

  fireEvent(window, new Event('beforeprint'));
  expect(wordsOnSheet()).toEqual(FAKE_WALLET.seed.split(' '));
  fireEvent(window, new Event('afterprint'));
  expect(wordsOnSheet()).toEqual([]);

  await userEvent.click(screen.getByText('Show recovery phrase'));
  expect(wordsOnSheet()).toEqual(FAKE_WALLET.seed.split(' '));
  await userEvent.click(screen.getByText('Hide recovery phrase'));
  expect(pageText()).not.toContain('abandon');
});

// The viewing key shows balance and history: on paper, inside the fold,
// and never on the screen.
test('the viewing key is drawn for the print job only', async () => {
  await generateFirstWallet(fakeWasm());
  expect(viewingKeyOnSheet()).toBe(false);

  await userEvent.click(screen.getByText('Show recovery phrase'));
  expect(viewingKeyOnSheet()).toBe(false);
  await userEvent.click(screen.getByText('Hide recovery phrase'));

  fireEvent(window, new Event('beforeprint'));
  expect(viewingKeyOnSheet()).toBe(true);
  fireEvent(window, new Event('afterprint'));
  expect(viewingKeyOnSheet()).toBe(false);
});

test('the Print button draws the viewing key for the job and takes it away when none starts', async () => {
  const realPrint = window.print;
  let keyAtPrint = false;
  window.print = () => { keyAtPrint = viewingKeyOnSheet(); };
  try {
    await generateFirstWallet(fakeWasm());
    await userEvent.click(screen.getByText('Print'));
    expect(keyAtPrint).toBe(true);
    expect(viewingKeyOnSheet()).toBe(false);
    expect(wordsOnSheet()).toEqual([]);
  } finally {
    window.print = realPrint;
  }
});

test('the viewing key is never on the page as text', async () => {
  await generateFirstWallet(fakeWasm());
  fireEvent(window, new Event('beforeprint'));
  expect(pageText()).not.toContain(FAKE_WALLET.ufvk);
  fireEvent(window, new Event('afterprint'));
});

test('the sheet is in the language the address asks for', async () => {
  window.history.pushState({}, '', '/?lang=pt-BR');
  try {
    await generateFirstWallet(fakeWasm());
    expect(screen.getByRole('article')).toHaveAttribute('lang', 'pt-BR');
    expect(pageText()).toContain('Frase de recuperação');
  } finally {
    window.history.pushState({}, '', '/');
  }
});

test('adding a wallet hides the recovery phrase again', async () => {
  await generateFirstWallet(fakeWasm());
  await userEvent.click(screen.getByLabelText('Text only'));
  await userEvent.click(screen.getByText('Show recovery phrase'));
  expect(pageText()).toContain(FAKE_WALLET.seed);

  // The new wallet has a phrase nobody asked to see yet.
  await userEvent.click(screen.getByText('Add New Wallet'));
  expect(pageText()).not.toContain(FAKE_WALLET.seed);
  expect(screen.getByText('Show recovery phrase')).toBeInTheDocument();
});

test('the phrase can be hidden even if the browser never reports the end of the print job', async () => {
  await generateFirstWallet(fakeWasm());
  await userEvent.click(screen.getByLabelText('Text only'));

  fireEvent(window, new Event('beforeprint'));
  expect(pageText()).toContain(FAKE_WALLET.seed);

  await userEvent.click(screen.getByText('Hide recovery phrase'));
  expect(pageText()).not.toContain(FAKE_WALLET.seed);
});

test('a print job ends with the phrase hidden, even if it was shown before', async () => {
  await generateFirstWallet(fakeWasm());
  await userEvent.click(screen.getByLabelText('Text only'));
  await userEvent.click(screen.getByText('Show recovery phrase'));

  fireEvent(window, new Event('beforeprint'));
  fireEvent(window, new Event('afterprint'));

  expect(pageText()).not.toContain(FAKE_WALLET.seed);
});

test('the Print button puts the phrase on the page before the print dialog opens', async () => {
  const realPrint = window.print;
  let phraseOnPageAtPrint = false;
  window.print = () => { phraseOnPageAtPrint = pageText().includes(FAKE_WALLET.seed); };

  try {
    await generateFirstWallet(fakeWasm());
    await userEvent.click(screen.getByLabelText('Text only'));
    await userEvent.click(screen.getByText('Print'));

    expect(phraseOnPageAtPrint).toBe(true);
  } finally {
    window.print = realPrint;
  }
});

test('the note tells people to check the paper, and says so when the phrase is on screen', async () => {
  await generateFirstWallet(fakeWasm());
  expect(pageText()).toMatch(/check that the 24 words are on the paper before you send funds/i);
  expect(pageText()).toMatch(/hidden on screen/i);

  await userEvent.click(screen.getByText('Show recovery phrase'));
  expect(pageText()).not.toMatch(/hidden on screen/i);
  expect(pageText()).toMatch(/recovery phrase is on screen/i);
});

// Runs `body` with window.print replaced, then puts the real one back.
async function withPrint(fakePrint, body) {
  const realPrint = window.print;
  window.print = fakePrint;
  try {
    await body();
  } finally {
    window.print = realPrint;
  }
}

test('the Print button takes the phrase back off the page when no print job starts', async () => {
  // An in-app browser where window.print does nothing.
  await withPrint(() => {}, async () => {
    await generateFirstWallet(fakeWasm());
    await userEvent.click(screen.getByLabelText('Text only'));
    await userEvent.click(screen.getByText('Print'));

    expect(pageText()).not.toContain(FAKE_WALLET.seed);
    expect(screen.getByText('Show recovery phrase')).toBeInTheDocument();
  });
});

test('the Print button survives a browser that cannot print', async () => {
  await withPrint(() => { throw new Error('printing is not supported'); }, async () => {
    await generateFirstWallet(fakeWasm());
    await userEvent.click(screen.getByLabelText('Text only'));
    await userEvent.click(screen.getByText('Print'));

    expect(pageText()).not.toContain(FAKE_WALLET.seed);
    expect(screen.getByText('Add New Wallet')).toBeInTheDocument();
  });
});

test('the phrase stays on the page while a print job that started is open', async () => {
  // The job starts (beforeprint) and has not ended yet (no afterprint).
  await withPrint(() => window.dispatchEvent(new Event('beforeprint')), async () => {
    await generateFirstWallet(fakeWasm());
    await userEvent.click(screen.getByLabelText('Text only'));
    await userEvent.click(screen.getByText('Print'));

    expect(pageText()).toContain(FAKE_WALLET.seed);

    fireEvent(window, new Event('afterprint'));
    expect(pageText()).not.toContain(FAKE_WALLET.seed);
  });
});

test('the first wallet starts hidden even after a stray print event', async () => {
  render(<Home wasm={fakeWasm()} />);
  fireEvent(window, new Event('beforeprint'));

  await userEvent.click(screen.getByText('finish collecting'));
  await userEvent.click(await screen.findByLabelText('Text only'));

  expect(pageText()).not.toContain(FAKE_WALLET.seed);
});
