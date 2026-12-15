import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/noto-naskh-arabic/arabic-400.css';
import '@fontsource/noto-naskh-arabic/arabic-600.css';
import './styles.css';
import { render } from 'preact';
import { unlockAudio } from './audio/player';
import { App } from './app';

// iOS lets a page play sound only after a tap; the first tap unlocks the shared audio element.
for (const type of ['touchend', 'click']) addEventListener(type, unlockAudio, { once: true, capture: true });

render(<App />, document.getElementById('app')!);
