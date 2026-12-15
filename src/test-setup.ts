import { cleanup } from '@testing-library/preact';
import { afterEach } from 'vitest';

// Vitest runs without globals, so Testing Library can't clear the page between tests by itself.
afterEach(cleanup);
