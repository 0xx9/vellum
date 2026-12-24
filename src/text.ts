const STOPWORDS = new Set([
  "a", "an", "the", "and", "or", "but", "if", "then", "so", "to", "of", "in", "on", "for", "with",
  "at", "by", "from", "as", "is", "are", "was", "were", "be", "been", "being", "it", "its", "this",
  "that", "these", "those", "i", "you", "he", "she", "we", "they", "them", "their", "our", "your",
  "not", "no", "yes", "do", "does", "did", "can", "could", "should", "would", "will", "just",
  "about", "into", "over", "after", "before", "than", "too", "very", "also", "more", "most",
  "في", "من", "على", "إلى", "عن", "مع", "هذا", "هذه", "ذلك", "تلك", "التي", "الذي", "و", "أو",
  "أن", "إن", "كان", "كانت", "هو", "هي", "هم", "ما", "لا", "لم", "لن", "قد", "كل", "بعد", "قبل",
]);

export interface Sentence {
  text: string;
  index: number;
  start: number;
}

export interface Chunk {
  id: string;
  text: string;
  start: number;
  end: number;
  sentenceStart: number;
  sentenceEnd: number;
}

export function normalizeText(input: string): string {
  return input.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function splitSentences(text: string): Sentence[] {
  const normalized = normalizeText(text);
  const sentences: Sentence[] = [];
  const pattern = /[^.!?؟\n]+(?:[.!?؟]+|$)/g;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = pattern.exec(normalized))) {
    const raw = match[0].trim();
    if (raw.length < 2) continue;
    sentences.push({ text: raw, index, start: match.index });
    index += 1;
  }
  if (sentences.length === 0 && normalized) {
    sentences.push({ text: normalized, index: 0, start: 0 });
  }
  return sentences;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

export function chunkText(text: string, maxChars = 320, overlapSentences = 1): Chunk[] {
  const sentences = splitSentences(text);
  const chunks: Chunk[] = [];
  let i = 0;
  while (i < sentences.length) {
    let end = i;
    let size = 0;
    while (end < sentences.length && (size === 0 || size + sentences[end]!.text.length + 1 <= maxChars)) {
      size += sentences[end]!.text.length + 1;
      end += 1;
    }
    const slice = sentences.slice(i, end);
    const first = slice[0]!;
    const last = slice[slice.length - 1]!;
    chunks.push({
      id: `c${chunks.length}`,
      text: slice.map((s) => s.text).join(" "),
      start: first.start,
      end: last.start + last.text.length,
      sentenceStart: first.index,
      sentenceEnd: last.index,
    });
    if (end >= sentences.length) break;
    i = Math.max(i + 1, end - overlapSentences);
  }
  return chunks;
}

export function titleFromText(text: string, fallback = "Untitled"): string {
  const line = normalizeText(text).split("\n").find((item) => item.trim().length > 0);
  if (!line) return fallback;
  return line.replace(/^#+\s*/, "").slice(0, 72);
}
