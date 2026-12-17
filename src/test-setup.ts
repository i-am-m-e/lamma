import { cleanup } from '@testing-library/preact';
import { afterAll, afterEach } from 'vitest';

// Vitest runs without globals, so Testing Library can't clear the page between tests by itself.
afterEach(cleanup);

// Preact runs effects after a frame or a 100 ms timer, whichever comes first. In a short test file the
// timer can fire after jsdom is gone and throw "cancelAnimationFrame is not defined", so let it run first.
afterAll(() => new Promise((done) => setTimeout(done, 120)));

// jsdom can't play media; stand in so components can call play() quietly.
Object.defineProperty(HTMLMediaElement.prototype, 'play', { configurable: true, value: () => Promise.resolve() });
Object.defineProperty(HTMLMediaElement.prototype, 'pause', { configurable: true, value: () => {} });
