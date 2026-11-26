import { render, screen } from '@testing-library/react';
import App from './App';

jest.mock('./wasm/web', () => ({
  __esModule: true,
  default: () => Promise.resolve({}),
  generate_wallet_with_salt: () => ({}),
}));

const mockFontRequests = [];

jest.mock('./design/fonts', () => ({
  __esModule: true,
  loadFonts: () => {
    mockFontRequests.push('requested');
    return Promise.resolve([]);
  },
}));

// A font file fetched later would be a network request after the wallet
// exists, and would fail for someone who went offline first.
test('asks for the typefaces when the page opens, before any wallet', async () => {
  render(<App />);

  expect(await screen.findByText(/move your mouse to gather entropy/i)).toBeInTheDocument();
  expect(mockFontRequests.length).toBeGreaterThan(0);
});
