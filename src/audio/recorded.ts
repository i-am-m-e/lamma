declare const __RECORDED_CLIPS__: string[];

/**
 * Fazzoura and kitchen clips that are on the site (see vite.config.ts). A fazzoura line gets its play
 * buttons once it is recorded; the kitchen opens once all of a dish's lines are.
 */
export const recorded = new Set<string>(__RECORDED_CLIPS__);
