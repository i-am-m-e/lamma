/** Make an account, Sign in, Forgot password and Delete account: reached from Settings → Your progress. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { AccountActions, Failure, NameCheck, Recovery, Signed } from '../../account/api';
import { phoneAccount } from '../../account';
import { nameAllowed } from '../../account/names';
import { checkUsername, otpauthUrl, passwordProblem, type PasswordProblem } from '../../account/keys';
import { qrModules, qrPath } from '../../account/qr';

interface ScreenProps {
  actions?: AccountActions;
  onDone?: () => void;
}

const toSettings = () => {
  location.hash = '#/settings';
};

/** Black on white with a 4-square margin, whatever the theme, so any camera can read it. */
function QrCode({ text }: { text: string }) {
  const modules = useMemo(() => qrModules(text), [text]);
  const size = modules.length + 8;
  return (
    <svg class="qr" role="img" aria-label="QR code to scan with your authenticator app" viewBox={`0 0 ${size} ${size}`}>
      <rect width={size} height={size} fill="#fff" />
      <path d={qrPath(modules, 4)} fill="#000" />
    </svg>
  );
}

const USERNAME_PROBLEM = 'A username is 3 to 20 letters or numbers, and may use . _ or -';
const PASSWORD_PROBLEM: Record<PasswordProblem, string> = {
  short: 'Use at least 6 characters.',
  long: 'Use 128 characters or fewer.',
  common: 'That password is too common. Try another.',
  username: "Your password can't be your username.",
  number: 'Add at least one number.',
  mix: 'Add a capital letter or a symbol, like ! or ?',
};
const PASSWORD_HINT = 'At least 6 characters, with a number and a capital letter or symbol. Longer is safer.';
const NAME_REFUSED = "That username has a word that isn't allowed. Try another.";
const NAME_TAKEN = 'That username is taken. Try another.';
/** How long typing must stop before a username is checked. */
const PAUSE_MS = 500;

export function waitText(seconds: number): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 90) return `Too many tries. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`;
  return `Too many tries. Try again in ${Math.ceil(seconds / 3600)} hours.`;
}

function failureText(f: Failure, context: 'signup' | 'signin' | 'reset' | 'delete'): string {
  switch (f.error) {
    case 'taken':
      return NAME_TAKEN;
    case 'name':
      return NAME_REFUSED;
    case 'signed-out':
      return 'Please sign in again first, then delete your account.';
    case 'wrong':
      if (context === 'delete') return 'Wrong password.';
      return context === 'reset' ? "That username and code don't match." : 'Wrong username or password.';
    case 'wait':
      return waitText(f.waitS ?? 60);
    case 'totp':
      return "That code didn't match. Type the newest code from the app.";
    case 'busy':
      return "Lamma can't do that right now. Nothing has changed, so please try again later.";
    case 'offline':
      return "Couldn't reach the internet. Try again when you're connected.";
    default:
      return "Something didn't look right. Check what you typed and try again.";
  }
}

/** The first problem with a username and password, in words, or null. */
function problemWith(username: string, password: string): string | null {
  const name = checkUsername(username);
  if (!name) return USERNAME_PROBLEM;
  const p = passwordProblem(name, password);
  return p ? PASSWORD_PROBLEM[p] : null;
}

const value = (e: Event) => (e.currentTarget as HTMLInputElement).value;

function Header({ title }: { title: string }) {
  return (
    <>
      <a class="back-link" href="#/settings">
        ‹ Settings
      </a>
      <h1>{title}</h1>
    </>
  );
}

interface UsernameFieldProps {
  text: string;
  onText: (t: string) => void;
  hint?: string;
  /** What the store says about the name, shown in place of the hint. */
  check?: { good: boolean; text: string } | null;
}

function UsernameField({ text, onText, hint, check }: UsernameFieldProps) {
  return (
    <div class="field">
      <label for="username">Username</label>
      <input
        id="username"
        type="text"
        value={text}
        autocomplete="username"
        autocapitalize="off"
        spellcheck={false}
        aria-describedby="username-note"
        aria-invalid={check?.good === false ? 'true' : undefined}
        onInput={(e) => onText(value(e))}
      />
      <div id="username-note" class="field-note">
        {hint && !check && <small>{hint}</small>}
        {/* Always there, so a screen reader reads out what appears in it. */}
        <small role="status" class={check ? (check.good ? 'name-free' : 'name-taken') : undefined}>
          {check?.text}
        </small>
      </div>
    </div>
  );
}

function PasswordField(props: { id: string; label: string; text: string; onText: (t: string) => void; autocomplete: string; hint?: string }) {
  const [show, setShow] = useState(false);
  const field = {
    id: props.id,
    value: props.text,
    autocomplete: props.autocomplete,
    autocapitalize: 'off' as const,
    spellcheck: false,
    onInput: (e: Event) => props.onText(value(e)),
  };
  return (
    <div class="field">
      <label for={props.id}>{props.label}</label>
      <div class="password-row">
        {/* Same element either way (Preact keeps the node), so the caret and keyboard stay put. */}
        {show ? <input type="text" {...field} /> : <input type="password" {...field} />}
        <button type="button" class="btn quiet" aria-pressed={show} onClick={() => setShow(!show)}>
          {show ? 'Hide' : 'Show'}
        </button>
      </div>
      {props.hint && <small>{props.hint}</small>}
    </div>
  );
}

function Alert({ text }: { text: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  // On a phone the form's end can be behind the tab bar.
  useEffect(() => ref.current?.scrollIntoView?.({ block: 'center' }), [text]);
  return text ? (
    <p ref={ref} class="msg error" role="alert">
      {text}
    </p>
  ) : null;
}

function Submit({ label, busy, disabled = false }: { label: string; busy: boolean; disabled?: boolean }) {
  return (
    <button type="submit" class="btn-main" disabled={busy || disabled}>
      {busy ? 'Checking…' : label}
    </button>
  );
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(true);
    } catch {
      // No clipboard: the text is selectable.
    }
  }
  return (
    <button type="button" class="btn quiet" onClick={copy}>
      {copied ? 'Copied' : label}
    </button>
  );
}

/** A recovery code to keep: Copy, and a tick before going on. */
function SaveCode({ code, note, onDone }: { code: string; note: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <div class="save-code">
      <h2>Your recovery code</h2>
      <div class="code-row">
        <code class="code">{code}</code>
        <CopyButton text={code} />
      </div>
      <p>{note}</p>
      <label class="choice">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.currentTarget.checked)} />
        <span>I've saved it</span>
      </label>
      <button type="button" class="btn-main" disabled={!saved} onClick={onDone}>
        Continue
      </button>
    </div>
  );
}

/** Checks a username with the store once typing stops. Null until there is an answer about this very name. */
function useNameCheck(typed: string, checkName: AccountActions['checkName']) {
  const name = checkUsername(typed);
  const [seen, setSeen] = useState<{ name: string; result: NameCheck } | null>(null);
  useEffect(() => {
    if (!name) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await checkName(name);
      if (current) setSeen({ name, result });
    }, PAUSE_MS);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [name]);
  return {
    result: seen && seen.name === name ? seen.result : null,
    /** Signing up found out more than the check did. */
    set: (result: NameCheck) => name && setSeen({ name, result }),
  };
}

function nameNote(typed: string, result: NameCheck | null): UsernameFieldProps['check'] {
  if (result === 'free') return { good: true, text: `${checkUsername(typed)} is free.` };
  if (result === 'taken') return { good: false, text: NAME_TAKEN };
  if (result === 'refused') return { good: false, text: NAME_REFUSED };
  return null;
}

export function NewAccount({ actions = phoneAccount, onDone = toSettings }: ScreenProps) {
  const [step, setStep] = useState<'form' | 'totp' | 'code'>('form');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [kind, setKind] = useState<'code' | 'totp'>('code');
  const [secret, setSecret] = useState('');
  const [totp, setTotp] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameCheck = useNameCheck(username, actions.checkName);

  async function send(recovery: Recovery) {
    setBusy(true);
    setError('');
    const r: Signed | Failure = await actions.signUp({ username, password, recovery });
    setBusy(false);
    if (!r.ok) {
      // A name that won't do is changed on the first step.
      if (r.error === 'taken' || r.error === 'name') {
        setStep('form');
        nameCheck.set(r.error === 'taken' ? 'taken' : 'refused');
      }
      return setError(failureText(r, 'signup'));
    }
    if (r.recoveryCode) {
      setRecoveryCode(r.recoveryCode);
      setStep('code');
    } else {
      onDone();
    }
  }

  async function submitForm(e: Event) {
    e.preventDefault();
    const problem = problemWith(username, password) ?? (nameAllowed(username) ? null : NAME_REFUSED);
    if (problem) return setError(problem);
    if (nameCheck.result === 'taken') return setError(NAME_TAKEN);
    setError('');
    if (kind === 'code') return void send({ kind: 'code' });
    // Don't have them set up the authenticator app for a name they can't have.
    if (!nameCheck.result) {
      setBusy(true);
      const result = await actions.checkName(username);
      setBusy(false);
      nameCheck.set(result);
      if (result === 'taken') return setError(NAME_TAKEN);
    }
    setSecret(actions.newSecret());
    setTotp('');
    setStep('totp');
  }

  const digits = totp.replace(/\s+/g, '');

  return (
    <main class="screen account with-tabs">
      <Header title="Make an account" />
      {step === 'form' && (
        <form onSubmit={submitForm}>
          <UsernameField text={username} onText={setUsername} hint="It doesn't need to be your real name." check={nameNote(username, nameCheck.result)} />
          <PasswordField
            id="password"
            label="Password"
            text={password}
            onText={setPassword}
            autocomplete="new-password"
            hint={PASSWORD_HINT}
          />
          <fieldset class="field">
            <legend>If you forget your password</legend>
            <label class="choice">
              <input type="radio" name="recovery" checked={kind === 'code'} onChange={() => setKind('code')} />
              <span>
                A recovery code
                <small>A one-time code to write down or keep in your notes.</small>
              </span>
            </label>
            <label class="choice">
              <input type="radio" name="recovery" checked={kind === 'totp'} onChange={() => setKind('totp')} />
              <span>
                An authenticator app
                <small>Like Google Authenticator, Microsoft Authenticator or iPhone Passwords.</small>
              </span>
            </label>
          </fieldset>
          <Alert text={error} />
          <Submit label={kind === 'code' ? 'Make my account' : 'Next'} busy={busy} />
        </form>
      )}

      {step === 'totp' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send({ kind: 'totp', secret, code: digits });
          }}
        >
          <h2>Add Lamma to your authenticator app</h2>
          <p>On this phone, tap the link. On another device, scan the code or type the key.</p>
          <a class="btn quiet" href={otpauthUrl(checkUsername(username) ?? username, secret)}>
            Open in authenticator app
          </a>
          <QrCode text={otpauthUrl(checkUsername(username) ?? username, secret)} />
          <div class="code-row">
            <code class="code">{secret.replace(/(.{4})(?!$)/g, '$1 ')}</code>
            <CopyButton text={secret} label="Copy key" />
          </div>
          <div class="field">
            <label for="totp">6-digit code from the app</label>
            <input
              id="totp"
              type="text"
              inputMode="numeric"
              autocomplete="one-time-code"
              value={totp}
              onInput={(e) => setTotp(value(e))}
            />
            <small>You'll only need the app if you forget your password.</small>
          </div>
          <Alert text={error} />
          <Submit label="Make my account" busy={busy} disabled={!/^\d{6}$/.test(digits)} />
          <button type="button" class="btn-second" onClick={() => setStep('form')}>
            Back
          </button>
        </form>
      )}

      {step === 'code' && (
        <SaveCode
          code={recoveryCode}
          note="If you forget your password, this code lets you set a new one. It works once. Keep it somewhere safe, like your notes or a photo."
          onDone={onDone}
        />
      )}
    </main>
  );
}

export function SignIn({ actions = phoneAccount, onDone = toSettings }: ScreenProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: Event) {
    e.preventDefault();
    if (!username.trim() || !password) return setError('Type your username and password.');
    setBusy(true);
    setError('');
    const r = await actions.signIn(username, password);
    setBusy(false);
    if (r.ok) onDone();
    else setError(failureText(r, 'signin'));
  }

  return (
    <main class="screen account with-tabs">
      <Header title="Sign in" />
      <form onSubmit={submit}>
        <UsernameField text={username} onText={setUsername} />
        <PasswordField id="password" label="Password" text={password} onText={setPassword} autocomplete="current-password" />
        <Alert text={error} />
        <Submit label="Sign in" busy={busy} />
      </form>
      <nav class="links">
        <a href="#/account/forgot">Forgot your password?</a>
        <a href="#/account/new">No account yet? Make an account</a>
      </nav>
    </main>
  );
}

export function Forgot({ actions = phoneAccount, onDone = toSettings }: ScreenProps) {
  const [username, setUsername] = useState('');
  const [recovery, setRecovery] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: Event) {
    e.preventDefault();
    const problem = problemWith(username, password) ?? (recovery.trim() ? null : 'Type your recovery code or authenticator code.');
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    const r = await actions.reset(username, recovery, password);
    setBusy(false);
    if (!r.ok) return setError(failureText(r, 'reset'));
    if (r.recoveryCode) setRecoveryCode(r.recoveryCode);
    else onDone();
  }

  if (recoveryCode) {
    return (
      <main class="screen account with-tabs">
        <Header title="Forgot password" />
        <p class="msg ok" role="status">
          Your password is changed, and other phones are signed out.
        </p>
        <SaveCode
          code={recoveryCode}
          note="This is your new recovery code: the old one no longer works. Keep it somewhere safe, like your notes or a photo."
          onDone={onDone}
        />
      </main>
    );
  }

  return (
    <main class="screen account with-tabs">
      <Header title="Forgot password" />
      <form onSubmit={submit}>
        <UsernameField text={username} onText={setUsername} />
        <div class="field">
          <label for="recovery">Recovery code or authenticator code</label>
          <input
            id="recovery"
            type="text"
            value={recovery}
            autocomplete="one-time-code"
            autocapitalize="characters"
            spellcheck={false}
            onInput={(e) => setRecovery(value(e))}
          />
          <small>The code you saved when you made your account, or the 6-digit code from your authenticator app.</small>
        </div>
        <PasswordField
          id="new-password"
          label="New password"
          text={password}
          onText={setPassword}
          autocomplete="new-password"
          hint={PASSWORD_HINT}
        />
        <Alert text={error} />
        <Submit label="Set new password" busy={busy} />
      </form>
      <small class="small-print">
        Without the password and the recovery code or app, an account can't be opened again. The progress on this phone stays
        either way.
      </small>
    </main>
  );
}

export function DeleteAccount({ actions = phoneAccount, onDone = toSettings }: ScreenProps) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: Event) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const r = await actions.deleteAccount(password);
    setBusy(false);
    if (r.ok) setDone(true);
    else setError(failureText(r, 'delete'));
  }

  return (
    <main class="screen account with-tabs">
      <Header title="Delete account" />
      {done ? (
        <>
          <p class="msg ok" role="status">
            Your account is deleted. Your progress is only on this phone now. To save it online again, go to Settings.
          </p>
          <button type="button" class="btn-main" onClick={onDone}>
            Done
          </button>
        </>
      ) : (
        <form onSubmit={submit}>
          <p>
            This deletes your username, your password and the progress saved in your account, and signs out every phone. It can't
            be undone, and someone else could take the username.
          </p>
          <p>Your progress stays on this phone, and is no longer saved online.</p>
          <PasswordField id="password" label="Password" text={password} onText={setPassword} autocomplete="current-password" />
          <Alert text={error} />
          <button type="submit" class="btn danger" disabled={busy || !password}>
            {busy ? 'Deleting…' : 'Delete my account'}
          </button>
          <a class="btn-second" href="#/settings">
            Keep my account
          </a>
        </form>
      )}
    </main>
  );
}

export type AccountScreenName = 'new' | 'signin' | 'forgot' | 'delete';

export function AccountScreen({ screen, ...props }: ScreenProps & { screen: AccountScreenName }) {
  if (screen === 'new') return <NewAccount {...props} />;
  if (screen === 'forgot') return <Forgot {...props} />;
  if (screen === 'delete') return <DeleteAccount {...props} />;
  return <SignIn {...props} />;
}
