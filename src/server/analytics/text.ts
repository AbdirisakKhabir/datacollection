/**
 * Text answers: tokenising and top words (spec §8). Pure functions.
 * Stop words are common Somali and English words that carry no meaning
 * on their own.
 */
export const STOP_WORDS = new Set([
  // Somali
  "waa", "iyo", "ka", "ku", "oo", "ah", "ee", "u", "la", "in", "aan", "ay", "uu", "si", "wax", "waxa", "waxaa", "waxay", "waxaan",
  "ama", "laakiin", "haddii", "sida", "maxaa", "ma", "mid", "kale", "badan", "aad", "aa", "ugu", "uga", "kuu", "loo", "lagu", "laga",
  "ayaa", "ayuu", "ayay", "ayaan", "isku", "isaga", "iyada", "anigu", "aniga", "adiga", "waan", "baa", "buu", "bay", "kan", "kaas",
  "tan", "taas", "kuwa", "halkan", "hadda", "mar", "markii", "intii", "ilaa", "dhan", "kasta", "jira", "jiro", "yahay", "tahay",
  "ahay", "ahaa", "noqon", "lahayd", "leh", "ka", "soo", "sii", "kala", "wuxuu", "waxuu", "wuu", "way", "weeye", "tahay",
  // English
  "the", "and", "is", "to", "a", "an", "of", "in", "it", "for", "on", "with", "as", "at", "by", "be", "are", "was", "were", "this",
  "that", "i", "you", "we", "they", "he", "she", "my", "your", "our", "me", "us", "but", "or", "not", "no", "so", "do", "does", "did",
  "have", "has", "had", "very", "more", "most", "can", "will", "would", "should", "there", "their", "them", "its", "from", "if",
  "all", "also", "just", "than", "too", "what", "which", "when", "how", "about", "am", "been", "get", "got", "is", "it's", "i'm",
]);

/** Lower-case words; keeps apostrophes inside words (Somali "su'aal"). */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}]+(?:['’][\p{L}]+)*/gu) ?? []).map((w) => w.replace(/’/g, "'"));
}

export function topWords(texts: string[], limit = 30): { word: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const text of texts) {
    for (const word of tokenize(text)) {
      if (word.length < 2 || STOP_WORDS.has(word)) continue;
      counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
    .slice(0, limit);
}

/** A REGEXP pattern matching `word` as a whole word (letters escaped). */
export function wordPattern(word: string) {
  const safe = tokenize(word)[0] ?? "";
  return `(^|[^[:alpha:]])${safe.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^[:alpha:]]|$)`;
}
