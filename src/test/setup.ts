import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { configure } from '@testing-library/dom';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { server } from './server';
// Route integration tests await session verification, seller approval and API
// reads. Allow that asynchronous chain to settle under jsdom/coverage startup.
// Assertions and Vitest's overall test deadline are unchanged; no retries/sleeps.
configure({ asyncUtilTimeout: 3000 });
vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

afterEach(cleanup);
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());
