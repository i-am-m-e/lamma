declare const __FAZZOURA_CLIPS__: string[];

/** Fazzoura clips that are on the site (see vite.config.ts): a line gets its play buttons once it is recorded. */
export const recorded = new Set<string>(__FAZZOURA_CLIPS__);
