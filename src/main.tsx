import './fonts.css';
import './styles.css';
import { render } from 'preact';
import { unlockAudio } from './audio/player';
import { App } from './app';
import { startSync } from './sync';

// iOS lets a page play sound only after a tap; the first tap unlocks the shared audio element.
for (const type of ['touchend', 'click']) addEventListener(type, unlockAudio, { once: true, capture: true });

// iPhones show a button as pressed (:active in styles.css) only on a page that listens for touches.
addEventListener('touchstart', () => {}, { passive: true });

render(<App />, document.getElementById('app')!);
startSync();
