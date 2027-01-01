/**
 * The Back button. Each page keeps, in the browser's own history, the page before it and how far down it was, so Back
 * still works after a reload and agrees with the phone's own back button.
 */
interface Kept {
  /** The page before this one; null when Lamma was opened here. */
  from?: string | null;
  /** How far down this page was when it was left by a link. */
  y?: number;
}

const kept = (): Kept => (history.state as Kept | null) ?? {};
const keep = (more: Kept) => history.replaceState({ ...kept(), ...more }, '');
const page = (hash: string) => (hash.length > 2 ? hash : '#/');

/** The page a page belongs under. */
export function up(hash: string): string {
  const [name, sub] = page(hash).slice(2).split('/');
  switch (name) {
    case 'chats':
      return sub ? '#/chats' : '#/spelling';
    case 'start':
      return sub ? '#/start' : '#/';
    case 'spelling':
    case 'grammar':
    case 'fazzoura':
    case 'kitchen':
      return sub ? `#/${name}` : '#/lessons';
    case 'cookbook':
    case 'said':
      return sub ? `#/${name}` : '#/sufra';
    case 'privacy':
    case 'account':
    case 'check':
      return '#/settings';
    default:
      return '#/';
  }
}

/** Lessons, reviews, chats and rounds: Back never opens one again. */
const isRound = (hash: string) => /^#\/(lesson|review|dialogue|spelling|chats|kitchen)\/|^#\/review$/.test(hash);

function isUnder(hash: string, top: string): boolean {
  for (let h = hash; h !== '#/'; h = up(h)) if (h === top) return true;
  return false;
}

/** Back, from a click on a link to the page above: to the page she came from, when that is a page to go back to. */
export function goBack(e: Event): void {
  const { from } = kept();
  if (!from || isRound(from) || isUnder(from, page(location.hash))) return; // the link goes up
  e.preventDefault();
  history.back();
}

/** Starts keeping track. `onPage` hears about every change of page, with how far down to show it. */
export function followPages(onPage: (y: number) => void): () => void {
  if (kept().from === undefined) keep({ from: null });
  const onHash = (e: HashChangeEvent) => {
    if (kept().from === undefined) keep({ from: page(new URL(e.oldURL).hash) });
    onPage(kept().y ?? 0);
  };
  // Before the link is followed, while this page is still the one showing.
  const onClick = (e: MouseEvent) => {
    if ((e.target as Element | null)?.closest?.('a[href^="#"]')) keep({ y: window.scrollY });
  };
  addEventListener('hashchange', onHash);
  document.addEventListener('click', onClick, true);
  return () => {
    removeEventListener('hashchange', onHash);
    document.removeEventListener('click', onClick, true);
  };
}
