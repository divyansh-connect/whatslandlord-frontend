// Translates English UI text while it is being rendered.
// Display only: component state, API payloads, comparisons and calculations always keep the original English value.
import de from './phrases.de.json';
import es from './phrases.es.json';

const DICTIONARIES: Record<string, Record<string, string>> = { es, de };

// "{0}" stands for a dynamic part, e.g. "Unit {0} deleted"
const buildPatterns = (dictionary: Record<string, string>) => Object.keys(dictionary)
  .filter((key) => key.includes('{0}') && key.replace(/\{\d+\}/g, '').replace(/[^a-z]/g, '').length >= 3)
  .map((key) => {
    const literals = key.split(/\{\d+\}/);
    const slots: string[] = [...key.matchAll(/\{(\d+)\}/g)].map((m) => m[1]);
    const source = literals.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]+?)');
    const hint = literals.reduce((a, b) => (b.length > a.length ? b : a), '');
    return { key, slots, hint, size: literals.join('').length, regex: new RegExp(`^${source}$`, 'i') };
  })
  .sort((a, b) => b.size - a.size);

let active = '';
let dictionary: Record<string, string> = {};
let patterns: ReturnType<typeof buildPatterns> = [];
const cache = new Map<string, string>();

/** English, or a language without a phrase list, shows the original text. */
export const setAutoTranslateLanguage = (language?: string | null) => {
  const next = language && Object.prototype.hasOwnProperty.call(DICTIONARIES, language) ? language : '';
  if (next === active) return;
  active = next;
  dictionary = DICTIONARIES[next] ?? {};
  patterns = buildPatterns(dictionary);
  cache.clear();
};

export const isAutoTranslateActive = () => active !== '';

// Splits off icons, spacing and punctuation around the phrase
const split = (text: string): [string, string, string] => {
  const m = /^([^\p{L}\p{N}{¿¡$]*)([\s\S]*?)([\s:.…,;*→←↑↓•|"'”“✓✔\-–—]*)$/u.exec(text);
  if (!m) return ['', text, ''];
  let [, before, phrase, after] = m;
  if (before.endsWith('(') && phrase.endsWith(')') && !phrase.includes('(')) {
    phrase = phrase.slice(0, -1);
    after = `)${after}`;
  } else if (before.includes('(') && phrase.includes(')')) {
    const i = before.lastIndexOf('(');
    phrase = before.slice(i) + phrase;
    before = before.slice(0, i);
  }
  return [before, phrase, after];
};

const matchCase = (source: string, target: string) => {
  const letters = source.replace(/\{\d+\}/g, '').replace(/[^\p{L}]/gu, '');
  if (letters.length > 1 && letters === letters.toUpperCase()) return target.toUpperCase();
  const first = /\p{L}/u.exec(source)?.[0] ?? '';
  const isLower = first !== '' && first === first.toLowerCase();
  // German nouns are capitalised everywhere
  if (isLower && active === 'de') return target;
  // Keep acronyms such as "PDF" or "ID" intact
  if (isLower) return /^\p{Lu}(?!\p{Lu})/u.test(target) ? target[0].toLowerCase() + target.slice(1) : target;
  return target.replace(/\p{L}/u, (c) => c.toUpperCase());
};

const translatePhrase = (phrase: string): string | null => {
  const lower = phrase.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(dictionary, lower)) return matchCase(phrase, dictionary[lower]);
  for (const p of patterns) {
    if (!lower.includes(p.hint)) continue;
    const m = p.regex.exec(phrase);
    if (!m) continue;
    const values: Record<string, string> = {};
    p.slots.forEach((slot, i) => {
      const [a, b, c] = split(m[i + 1]);
      const known = dictionary[b.toLowerCase()];
      values[slot] = known ? a + matchCase(b, known) + c : m[i + 1];
    });
    return dictionary[p.key].replace(/\{(\d+)\}/g, (_, slot) => values[slot] ?? '');
  }
  return null;
};

export const translateText = (text: string): string => {
  if (!active || typeof text !== 'string' || text.length > 900 || !/[A-Za-z]{2}/.test(text)) return text;
  const cached = cache.get(text);
  if (cached !== undefined) return cached;
  const [lead, body, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!.slice(1);
  const [before, phrase, after] = split(body.replace(/\s+/g, ' '));
  const translated = translatePhrase(phrase);
  const result = translated === null ? text : lead + before + translated + after + trail;
  if (cache.size > 5000) cache.clear();
  cache.set(text, result);
  return result;
};

const TEXT_PROPS = ['placeholder', 'alt', 'aria-label'];

/** Returns the props to render: the same object when there is nothing to translate. */
export const translateProps = (type: any, props: any): any => {
  if (!active || !props || props.translate === 'no' || type === 'style' || type === 'script') return props;
  let next: any = props;
  const set = (name: string, value: any) => {
    if (next === props) next = { ...props };
    next[name] = value;
  };
  const { children } = props;
  if (typeof children === 'string') {
    const value = translateText(children);
    if (value !== children) set('children', value);
  } else if (Array.isArray(children) && children.some((c) => typeof c === 'string')) {
    const value = children.map((c) => (typeof c === 'string' ? translateText(c) : c));
    if (value.some((c, i) => c !== children[i])) set('children', value);
  }
  // Without a value attribute the visible text IS the submitted value, so pin the original first
  if (type === 'option' && next !== props && props.value === undefined) {
    set('value', Array.isArray(children) ? children.join('') : children);
  }
  // Components may use "title" for logic, so only translate it on real DOM elements
  if (typeof type === 'string' && typeof props.title === 'string') {
    const value = translateText(props.title);
    if (value !== props.title) set('title', value);
  }
  for (const name of TEXT_PROPS) {
    if (typeof props[name] !== 'string') continue;
    const value = translateText(props[name]);
    if (value !== props[name]) set(name, value);
  }
  return next;
};
