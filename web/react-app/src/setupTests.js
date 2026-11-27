// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';
import { TextDecoder, TextEncoder } from 'util';

// react-router 7 expects these globals; the jsdom bundled with CRA lacks them.
Object.assign(global, { TextDecoder, TextEncoder });

// The jsdom bundled with CRA has no crypto.getRandomValues. The page uses it
// for "Generate now" and to pick the words it asks back; give tests Node's.
if (!global.crypto || typeof global.crypto.getRandomValues !== 'function') {
  Object.defineProperty(global, 'crypto', { value: require('crypto').webcrypto, configurable: true });
}
