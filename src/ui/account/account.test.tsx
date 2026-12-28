import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { AccountActions, Failure, NameCheck, Signed } from '../../account/api';
import { qrModules, qrPath } from '../../account/qr';
import { DeleteAccount, Forgot, NewAccount, SignIn } from './screens';

const TOKEN = 't'.repeat(43);
const SECRET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const ok = (extra: Partial<Signed> = {}): Signed => ({ ok: true, username: 'dina_k', token: TOKEN, ...extra });
const fail = (error: Failure['error'], waitS?: number): Failure => ({ ok: false, error, ...(waitS ? { waitS } : {}) });

function actions(answer: Promise<Signed | Failure> | (Signed | Failure) = ok()): AccountActions & Record<string, ReturnType<typeof vi.fn>> {
  return {
    signUp: vi.fn(async () => answer),
    signIn: vi.fn(async () => answer),
    reset: vi.fn(async () => answer),
    checkName: vi.fn(async (): Promise<NameCheck> => 'free'),
    newSecret: vi.fn(() => SECRET),
    signOut: vi.fn(async () => {}),
    deleteAccount: vi.fn(async (): Promise<{ ok: true } | Failure> => ({ ok: true })),
  };
}

const type = (label: RegExp | string, value: string) => fireEvent.input(screen.getByLabelText(label), { target: { value } });
const press = (name: RegExp | string) => fireEvent.click(screen.getByRole('button', { name }));

describe('making an account with a recovery code', () => {
  test('shows the code with Copy, and goes on only once "I\'ve saved it" is ticked', async () => {
    const a = actions(ok({ recoveryCode: 'K7PQ-3MXD-9TRA-WH2C' }));
    const onDone = vi.fn();
    render(<NewAccount actions={a} onDone={onDone} />);
    type('Username', 'Dina_K');
    type('Password', 'Tea with tata 1');
    press('Make my account');
    expect(await screen.findByText('K7PQ-3MXD-9TRA-WH2C')).toBeTruthy();
    expect(a.signUp).toHaveBeenCalledWith({ username: 'Dina_K', password: 'Tea with tata 1', recovery: { kind: 'code' } });
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
    const next = screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("I've saved it"));
    expect(next.disabled).toBe(false);
    fireEvent.click(next);
    expect(onDone).toHaveBeenCalled();
  });

  test('shows "Checking…" while the password is hashed and sent', async () => {
    let finish: (v: Signed) => void = () => {};
    const a = actions(new Promise<Signed>((r) => (finish = r)));
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'Tea with tata 1');
    press('Make my account');
    const busy = (await screen.findByRole('button', { name: 'Checking…' })) as HTMLButtonElement;
    expect(busy.disabled).toBe(true);
    finish(ok({ recoveryCode: 'K7PQ-3MXD-9TRA-WH2C' }));
    expect(await screen.findByText('K7PQ-3MXD-9TRA-WH2C')).toBeTruthy();
  });

  test('a username or password that will not do is explained before anything is sent', async () => {
    const a = actions();
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    type('Username', 'ab');
    type('Password', 'Tea with tata 1');
    press('Make my account');
    expect((await screen.findByRole('alert')).textContent).toMatch(/3 to 20 letters/);
    type('Username', 'dina_k');
    type('Password', 'password');
    press('Make my account');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/too common/));
    type('Password', 'short');
    press('Make my account');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/at least 6 characters/));
    type('Password', 'Tea with tata');
    press('Make my account');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/at least one number/));
    type('Password', 'tea with tata 1');
    press('Make my account');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/capital letter or a symbol/));
    type('Username', 'sh1t_head');
    type('Password', 'Tea with tata 1');
    press('Make my account');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/word that isn't allowed/));
    expect(a.signUp).not.toHaveBeenCalled();
  });

  test('a problem is brought into view, clear of the tab bar', async () => {
    const seen = vi.fn();
    Element.prototype.scrollIntoView = seen;
    render(<NewAccount actions={actions()} onDone={vi.fn()} />);
    press('Make my account');
    await screen.findByRole('alert');
    await waitFor(() => expect(seen).toHaveBeenCalledWith({ block: 'center' }));
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  test('a taken name says so', async () => {
    render(<NewAccount actions={actions(fail('taken'))} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'Tea with tata 1');
    press('Make my account');
    expect((await screen.findByRole('alert')).textContent).toBe('That username is taken. Try another.');
  });

  test('a name the store refuses says so', async () => {
    render(<NewAccount actions={actions(fail('name'))} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'Tea with tata 1');
    press('Make my account');
    expect((await screen.findByRole('alert')).textContent).toMatch(/word that isn't allowed/);
  });

  test('the password rules are shown before typing', () => {
    render(<NewAccount actions={actions()} onDone={vi.fn()} />);
    expect(screen.getByText('At least 6 characters, with a number and a capital letter or symbol. Longer is safer.')).toBeTruthy();
  });

  test('the username hint says it needn\'t be a real name', () => {
    render(<NewAccount actions={actions()} onDone={vi.fn()} />);
    expect(screen.getByText(/doesn't need to be your real name/)).toBeTruthy();
  });
});

describe('checking the username while it is typed', () => {
  afterEach(() => void vi.useRealTimers());
  const settle = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  const status = () => screen.getByRole('status').textContent;

  test('says a taken name is taken once typing stops, before any password', async () => {
    vi.useFakeTimers();
    const a = actions();
    vi.mocked(a.checkName).mockResolvedValue('taken');
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    for (const t of ['d', 'di', 'din', 'dina', 'dina_', 'dina_k']) {
      type('Username', t);
      await settle(100);
    }
    expect(a.checkName).not.toHaveBeenCalled();
    await settle(500);
    expect(vi.mocked(a.checkName).mock.calls).toEqual([['dina_k']]); // once, not once a letter
    expect(status()).toBe('That username is taken. Try another.');
    expect((screen.getByLabelText('Username') as HTMLInputElement).getAttribute('aria-invalid')).toBe('true');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  test('says when it is free, and stops saying so as soon as it changes', async () => {
    vi.useFakeTimers();
    const a = actions();
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    type('Username', 'Dina_K');
    await settle(600);
    expect(status()).toBe('dina_k is free.');
    type('Username', 'Dina_K2');
    expect(status()).toBe('');
  });

  test('a slow answer about an earlier name is ignored', async () => {
    vi.useFakeTimers();
    let first: (v: NameCheck) => void = () => {};
    const a = actions();
    vi.mocked(a.checkName).mockImplementationOnce(() => new Promise<NameCheck>((r) => (first = r)));
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    await settle(600);
    type('Username', 'dina_k2');
    await settle(600);
    first('taken');
    await settle(0);
    expect(status()).toBe('dina_k2 is free.');
  });

  test('a swear word is refused, and an unfinished name or no answer says nothing', async () => {
    vi.useFakeTimers();
    const a = actions();
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    type('Username', 'di');
    await settle(600);
    expect(status()).toBe('');
    expect(a.checkName).not.toHaveBeenCalled();
    vi.mocked(a.checkName).mockResolvedValue('refused');
    type('Username', 'sh1t_head');
    await settle(600);
    expect(status()).toMatch(/word that isn't allowed/);
    vi.mocked(a.checkName).mockResolvedValue('unknown');
    type('Username', 'dina_k');
    await settle(600);
    expect(status()).toBe('');
  });

  test('a name known to be taken is not sent, whatever the password', async () => {
    vi.useFakeTimers();
    const a = actions();
    vi.mocked(a.checkName).mockResolvedValue('taken');
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    await settle(600);
    type('Password', 'Tea with tata 1');
    press('Make my account');
    await settle(0);
    expect(screen.getByRole('alert').textContent).toBe('That username is taken. Try another.');
    expect(a.signUp).not.toHaveBeenCalled();
  });

  test('a name taken by someone else in the meantime no longer says it is free', async () => {
    vi.useFakeTimers();
    render(<NewAccount actions={actions(fail('taken'))} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    await settle(600);
    expect(status()).toBe('dina_k is free.');
    type('Password', 'Tea with tata 1');
    press('Make my account');
    await settle(0);
    expect(status()).toBe('That username is taken. Try another.');
  });

  test('with no answer about the name, the authenticator step still opens', async () => {
    const a = actions();
    vi.mocked(a.checkName).mockResolvedValue('unknown');
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'Tea with tata 1');
    fireEvent.click(screen.getByLabelText(/An authenticator app/));
    press('Next');
    expect(await screen.findByLabelText('6-digit code from the app')).toBeTruthy();
  });

  test('with an authenticator app, a taken name stops before the app is set up, however fast Next is pressed', async () => {
    const a = actions();
    vi.mocked(a.checkName).mockResolvedValue('taken');
    render(<NewAccount actions={a} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'Tea with tata 1');
    fireEvent.click(screen.getByLabelText(/An authenticator app/));
    press('Next');
    expect((await screen.findByRole('alert')).textContent).toBe('That username is taken. Try another.');
    expect(screen.queryByRole('img', { name: /QR code/ })).toBeNull();
    expect(a.newSecret).not.toHaveBeenCalled();
  });
});

describe('making an account with an authenticator app', () => {
  test('shows a QR code, the key as text and the app link, and needs the 6-digit code', async () => {
    const a = actions();
    const onDone = vi.fn();
    render(<NewAccount actions={a} onDone={onDone} />);
    type('Username', 'Dina_K');
    type('Password', 'Tea with tata 1');
    fireEvent.click(screen.getByLabelText(/An authenticator app/));
    press('Next');
    expect(await screen.findByText('ABCD EFGH IJKL MNOP QRST UVWX YZ23 4567')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open in authenticator app/ }).getAttribute('href')).toBe(
      `otpauth://totp/Lamma:dina_k?secret=${SECRET}&issuer=Lamma`,
    );
    const qr = screen.getByRole('img', { name: 'QR code to scan with your authenticator app' });
    expect(qr.querySelector('path')?.getAttribute('d')).toBe(
      qrPath(qrModules(`otpauth://totp/Lamma:dina_k?secret=${SECRET}&issuer=Lamma`), 4),
    );
    const make = screen.getByRole('button', { name: 'Make my account' }) as HTMLButtonElement;
    expect(make.disabled).toBe(true);
    type('6-digit code from the app', '123 45');
    expect(make.disabled).toBe(true);
    type('6-digit code from the app', '123 456');
    expect(make.disabled).toBe(false);
    fireEvent.click(make);
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(a.signUp).toHaveBeenCalledWith({
      username: 'Dina_K',
      password: 'Tea with tata 1',
      recovery: { kind: 'totp', secret: SECRET, code: '123456' },
    });
  });

  test('a taken name goes back to the first step, where it can be changed', async () => {
    render(<NewAccount actions={actions(fail('taken'))} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'Tea with tata 1');
    fireEvent.click(screen.getByLabelText(/An authenticator app/));
    press('Next');
    await screen.findByLabelText('6-digit code from the app');
    type('6-digit code from the app', '123456');
    press('Make my account');
    expect((await screen.findByRole('alert')).textContent).toBe('That username is taken. Try another.');
    expect((screen.getByLabelText('Username') as HTMLInputElement).value).toBe('dina_k');
  });

  test('a code that does not match says so', async () => {
    render(<NewAccount actions={actions(fail('totp'))} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'Tea with tata 1');
    fireEvent.click(screen.getByLabelText(/An authenticator app/));
    press('Next');
    await screen.findByLabelText('6-digit code from the app');
    type('6-digit code from the app', '123456');
    press('Make my account');
    expect((await screen.findByRole('alert')).textContent).toMatch(/didn't match/);
  });
});

describe('signing in', () => {
  test('a wrong password says so', async () => {
    render(<SignIn actions={actions(fail('wrong'))} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'not it at all');
    press('Sign in');
    expect((await screen.findByRole('alert')).textContent).toBe('Wrong username or password.');
  });

  test('too many tries says how long to wait', async () => {
    render(<SignIn actions={actions(fail('wait', 240))} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type('Password', 'not it at all');
    press('Sign in');
    expect((await screen.findByRole('alert')).textContent).toBe('Too many tries. Try again in 4 minutes.');
  });

  test('the right password finishes', async () => {
    const a = actions();
    const onDone = vi.fn();
    render(<SignIn actions={a} onDone={onDone} />);
    type('Username', 'dina_k');
    type('Password', 'tea with tata');
    press('Sign in');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(a.signIn).toHaveBeenCalledWith('dina_k', 'tea with tata');
  });

  test('the password can be shown and hidden', () => {
    render(<SignIn actions={actions()} onDone={vi.fn()} />);
    const field = screen.getByLabelText('Password') as HTMLInputElement;
    expect(field.type).toBe('password');
    press('Show');
    expect(field.type).toBe('text');
    press('Hide');
    expect(field.type).toBe('password');
  });

  test('links to a forgotten password and to making an account', () => {
    render(<SignIn actions={actions()} onDone={vi.fn()} />);
    expect(screen.getByRole('link', { name: /Forgot your password/ }).getAttribute('href')).toBe('#/account/forgot');
    expect(screen.getByRole('link', { name: /Make an account/ }).getAttribute('href')).toBe('#/account/new');
  });
});

describe('a forgotten password', () => {
  test('a recovery code sets the new password and shows the next code to save', async () => {
    const a = actions(ok({ recoveryCode: 'AAAA-BBBB-CCCC-DDDD' }));
    const onDone = vi.fn();
    render(<Forgot actions={a} onDone={onDone} />);
    type('Username', 'dina_k');
    type(/Recovery code or authenticator code/, 'k7pq 3mxd 9tra wh2c');
    type('New password', 'A new password 1');
    press('Set new password');
    expect(await screen.findByText('AAAA-BBBB-CCCC-DDDD')).toBeTruthy();
    expect(a.reset).toHaveBeenCalledWith('dina_k', 'k7pq 3mxd 9tra wh2c', 'A new password 1');
    expect(screen.getByText(/old one no longer works/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText("I've saved it"));
    press('Continue');
    expect(onDone).toHaveBeenCalled();
  });

  test('an authenticator code finishes straight away', async () => {
    const onDone = vi.fn();
    render(<Forgot actions={actions()} onDone={onDone} />);
    type('Username', 'dina_k');
    type(/Recovery code or authenticator code/, '123456');
    type('New password', 'A new password 1');
    press('Set new password');
    await waitFor(() => expect(onDone).toHaveBeenCalled());
  });

  test('a code that does not match says so', async () => {
    render(<Forgot actions={actions(fail('wrong'))} onDone={vi.fn()} />);
    type('Username', 'dina_k');
    type(/Recovery code or authenticator code/, '123456');
    type('New password', 'A new password 1');
    press('Set new password');
    expect((await screen.findByRole('alert')).textContent).toBe("That username and code don't match.");
  });
});

describe('deleting an account', () => {
  test('says what goes and what stays, and asks for the password', async () => {
    const a = actions();
    const onDone = vi.fn();
    render(<DeleteAccount actions={a} onDone={onDone} />);
    expect(screen.getByText(/can't be undone/)).toBeTruthy();
    expect(screen.getByText(/stays on this phone/)).toBeTruthy();
    const button = screen.getByRole('button', { name: 'Delete my account' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    type('Password', 'old password');
    expect(button.disabled).toBe(false);
    fireEvent.click(button);
    expect((await screen.findByRole('status')).textContent).toBe(
      'Your account is deleted. Your progress is only on this phone now. To save it online again, go to Settings.',
    );
    expect(a.deleteAccount).toHaveBeenCalledWith('old password');
    press('Done');
    expect(onDone).toHaveBeenCalled();
  });

  test.each([
    ['wrong', 'Wrong password.'],
    ['signed-out', 'Please sign in again first, then delete your account.'],
    ['offline', "Couldn't reach the internet. Try again when you're connected."],
    ['busy', "Lamma can't do that right now. Nothing has changed, so please try again later."],
  ] as const)('%s is explained', async (error, text) => {
    const a = actions();
    a.deleteAccount = vi.fn(async () => fail(error));
    render(<DeleteAccount actions={a} onDone={vi.fn()} />);
    type('Password', 'old password');
    press('Delete my account');
    expect((await screen.findByRole('alert')).textContent).toBe(text);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
