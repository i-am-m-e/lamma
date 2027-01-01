export type CharacterId =
  | 'me' | 'tata' | 'samia' | 'dina' | 'salma' | 'karim' | 'hany' | 'mai' | 'farida' | 'youssef'
  | 'waiter' | 'seller';

export const CHARACTER_IDS: readonly CharacterId[] = [
  'me', 'tata', 'samia', 'dina', 'salma', 'karim', 'hany', 'mai', 'farida', 'youssef',
  'waiter', 'seller',
];

/** Who a phrase is said to: a woman, a man, a group, the learner about herself, or anyone. */
export type Audience = 'f' | 'm' | 'pl' | 'self' | 'any';

export const AUDIENCES: readonly Audience[] = ['f', 'm', 'pl', 'self', 'any'];

export interface Character {
  id: CharacterId;
  name: string;
  ar: string;
  gender: 'f' | 'm';
  child?: boolean;
  /** Someone outside the family, met in a chat. Practice never asks what to say to them. */
  stranger?: boolean;
  voice: string;
}

export interface Phrase {
  id: string;
  unit: number;
  lesson: number;
  ar: string;
  tr: string;
  en: string;
  to: Audience;
  /** Who says it. Defaults to the learner. */
  by: CharacterId;
  forms?: string[];
  replies?: string[];
  note?: string;
  /** Spelling used only to make the audio, when the displayed spelling reads wrongly. */
  voiceText?: string;
}

export interface Lesson {
  id: string;
  unit: number;
  n: number;
  title: string;
  phraseIds: string[];
}

export interface WrongOption {
  ar: string;
  tr: string;
}

export interface DialogueLine {
  id: string;
  speaker: CharacterId;
  ar: string;
  tr: string;
  en: string;
  voiceText?: string;
  /** Only on the learner's lines: two plausible but wrong replies for "Your turn", or one at a choice. */
  wrong?: WrongOption[];
  /** Only on the learner's lines: the ids of the lines right after it that are right replies here too. */
  or?: string[];
  /** Only said if she picked this reply at a choice. */
  after?: string;
}

export interface DialogueQuestion {
  q: string;
  options: string[];
  answer: number;
}

export interface Dialogue {
  id: string;
  unit: number;
  title: string;
  /** Where she is and what is going on, shown before anyone speaks. */
  scene?: string;
  /** Every line, whichever way the chat goes: see domain/chat.ts. */
  lines: DialogueLine[];
  /** One thing worth knowing about the place or the custom, shown when the chat is over. */
  tip?: string;
  questions: DialogueQuestion[];
}

export interface GlossEntry {
  ar: string;
  tr: string;
  en: string;
}

export interface Unit {
  n: number;
  title: string;
  titleAr: string;
  /** What she can do after this unit, for "Find my starting point", with one of its phrases as a sample. */
  canDo?: { text: string; phrase: string };
  lessons: Lesson[];
  dialogue?: Dialogue;
  glossary: GlossEntry[];
}

/** A word for "Long or short?": its spelling, and one with a vowel letter left out or added. */
/** A short read on how the language works, with recorded phrases to hear and a few questions. */
export interface GrammarTopic {
  id: string;
  /** Arabic shown beside it in the menu. */
  mark: string;
  title: string;
  about: string;
  lead: string;
  /** examples: phrase ids. letters: a row of letters the rule is about. */
  sections: { title: string; text: string; letters?: string; examples: string[] }[];
  /** The right option comes first. `phrase` is the one played with the answer. */
  questions: { phrase: string; word?: string; ask: string; options: string[]; why: string }[];
}

/** The daily riddle: something every Egyptian knows, with a line to try on the family. */
export interface Fazzoura {
  id: string;
  topic: string;
  ask: string;
  /** The right option comes first. */
  options: string[];
  story: string;
  say: { ar: string; tr: string; en: string; to: Audience };
  /** Where to read more. */
  source: { name: string; url: string };
  /** How to cook it, on a food site. */
  recipe?: { name: string; url: string };
  /** Songs or scenes, played through YouTube's own player. */
  videos: { verb: 'Listen' | 'Watch'; title: string; youtube: string }[];
}

export interface SpellWord {
  right: string;
  wrong: string;
  /** The vowel letter the two differ by; '' when they don't differ by exactly one letter. */
  letter: string;
  /** The vowel is long, so the right spelling has the letter. */
  long: boolean;
}

/** One message in a group chat: as typed, then in the app's usual spelling. */
export interface GroupMessage {
  by: CharacterId;
  raw: string;
  ar: string;
  tr: string;
  en: string;
  note?: string;
}

export interface GroupQuestion {
  q: string;
  /** A message, or a word from it, quoted above the choices. */
  about?: string;
  /** The right option comes first. */
  options: string[];
  why: string;
}

export interface GroupChat {
  id: string;
  title: string;
  scene: string;
  messages: GroupMessage[];
  questions: GroupQuestion[];
}

export interface GroupChats {
  /** How people type: what you see, what it stands for, and why. */
  habits: { raw: string; ar: string; text: string }[];
  chats: GroupChat[];
}

/** Something Tata says in her kitchen (the cooking game), as clip k/<id>. */
export interface KitchenLine {
  ar: string;
  tr: string;
  en: string;
}

export interface Content {
  cast: Record<CharacterId, Character>;
  units: Unit[];
  phrases: Record<string, Phrase>;
  /** Keyed by normalizeArabic(word). */
  glossary: Map<string, GlossEntry>;
  /** Old phrase id → new id, from content/renamed.yaml, so saved progress follows a rename. */
  renamed: Record<string, string>;
  /** From content/spelling.yaml. */
  spelling: SpellWord[];
  /** From content/grammar.yaml. */
  grammar: GrammarTopic[];
  /** From content/fazzouras.yaml, in the order they come up. */
  fazzouras: Fazzoura[];
  /** From content/group-chats.yaml. */
  groupChats: GroupChats;
  /** From content/kitchen.yaml, by id. */
  kitchen: Record<string, KitchenLine>;
}
