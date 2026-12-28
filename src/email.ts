/** One plain email address. Used by the report form and by the store, which gets the same answer. */
export const isEmail = (s: string): boolean => s.length <= 254 && /^[^\s@<>()[\],;:"\\]{1,64}@[^\s@<>()[\],;:"\\]{1,185}\.[A-Za-z]{2,}$/.test(s);
