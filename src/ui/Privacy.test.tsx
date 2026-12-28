import { render, screen } from '@testing-library/preact';
import { expect, test } from 'vitest';
import { parseRoute } from '../app';
import { PrivacyScreen } from './Privacy';

test('the privacy note has its own address', () => {
  expect(parseRoute('#/privacy')).toEqual({ name: 'privacy' });
});

test('it says what is saved, where, for how long, and how to delete it', () => {
  render(<PrivacyScreen />);
  const text = screen.getByRole('main').textContent!;
  for (const fact of [/name you type.*stays on this phone/i, /Cloudflare/, /GitHub/, /YouTube/, /never sees your password/i, /two days/, /30 days/, /7 days/, /Delete my online copy/, /Delete account/, /18/, /computer-made/, /Checking mode/, /until you delete it/, /last used/, /about a minute/])
    expect(text).toMatch(fact);
  expect(screen.getByRole('link', { name: 'Open Settings' }).getAttribute('href')).toBe('#/settings');
});

test('it says what Report a problem puts in an email, and that nothing goes until it is sent', () => {
  render(<PrivacyScreen />);
  const item = screen.getByText(/Report a problem/).textContent!;
  for (const fact of [/your own email/, /page/, /words showing/, /device/, /version/, /until you press send/, /your email address/i]) expect(item).toMatch(fact);
});

test('questions go to the address made for Lamma, and no other', () => {
  render(<PrivacyScreen />);
  const link = screen.getByRole('link', { name: 'endless.prairie.skies@gmail.com' });
  expect(link.getAttribute('href')).toBe('mailto:endless.prairie.skies@gmail.com');
  expect(screen.getByRole('main').textContent!.split('@')).toHaveLength(2); // one address in the whole note
});
