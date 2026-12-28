import { CONTACT } from '../report';
import { BackBar } from './kit';

/** The privacy note (`#/privacy`), linked from the welcome and Settings. Keep it true: it says what the code does. */
export function PrivacyScreen() {
  return (
    <main class="screen privacy">
      <BackBar />
      <h1>Privacy</h1>
      <p class="lead">Lamma is a small, free app run by one person. It has no ads and no tracking, and nothing is sold.</p>

      <h2>On this phone</h2>
      <ul>
        <li>Your lessons, reviews, prizes and settings.</li>
        <li>The name you type on the first screen. It stays on this phone.</li>
      </ul>

      <h2>Saved online</h2>
      <ul>
        <li>
          A copy of your progress and settings, without your name, so you don't lose them. It includes any notes you write in
          Checking mode. It starts the first time you open Lamma, under a random code or your account, and stays until you
          delete it.
        </li>
        <li>
          If you make an account: your username, when it was made and last used, and scrambled versions of your password and recovery code (or your authenticator
          app's key, locked). Lamma never sees your password.
        </li>
        <li>
          To stop people guessing passwords or flooding the mailbox, Lamma counts sign-ups, username checks, wrong tries,
          problem reports and feedback by internet address and username. Addresses are deleted within two days, and usernames after 30 days.
        </li>
      </ul>
      <p>
        The person who runs Lamma could open the saved progress and see usernames. Nobody can see your password, not even them.
      </p>

      <h2>Where it is</h2>
      <ul>
        <li>Cloudflare stores the online copy and the accounts. Its computers may be outside your country.</li>
        <li>
          Problem reports and feedback go through Cloudflare, which doesn't keep them, to a Google mailbox. Only the person who runs Lamma
          reads them.
        </li>
        <li>GitHub hosts the app, and keeps visitors' internet addresses for security.</li>
        <li>
          Videos come from YouTube, and nothing loads from there until you tap one. Then Google may collect information about
          you. Recipe and "Learn more" links open other websites, with their own rules.
        </li>
      </ul>

      <h2>How to delete it</h2>
      <ul>
        <li>With an account: Settings, then Name and account, then Delete account.</li>
        <li>Without one: Settings, then Name and account, then Delete my online copy.</li>
        <li>On this phone: Settings, then Backup and reset, then Reset progress. Or remove the app and its website data.</li>
        <li>A problem report or feedback you sent: write to the address below.</li>
      </ul>
      <p>Deleting takes about a minute. Cloudflare can restore account records for up to 7 days; after that they're gone.</p>
      <a class="btn" href="#/settings">
        Open Settings
      </a>

      <h2>Good to know</h2>
      <ul>
        <li>The voices are computer-made (AI), with Google's Gemini. They aren't real people.</li>
        <li>Lamma is for people aged 18 and over.</li>
        <li>
          Report a problem sends what you write, with the page, the words showing, your device and Lamma's version. Your name
          and username aren't sent, and your email address only if you add it. Nothing goes until you tap Send.
        </li>
        <li>Share feedback, in Settings under Help and about, works the same way. It sends what you write, your device and Lamma's version.</li>
        <li>
          Questions or problems? Write to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </li>
      </ul>
      <p class="small-print">Last changed 28 December 2026.</p>
    </main>
  );
}
