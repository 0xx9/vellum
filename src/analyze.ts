import { splitSentences, tokenize, type Sentence } from "./text.ts";

export interface RankedSentence {
  sentence: Sentence;
  score: number;
}

export interface Keyword {
  term: string;
  score: number;
}

export interface ActionItem {
  text: string;
  kind: "action" | "decision" | "risk";
}

const ACTION_RE =
  /\b(todo|to-do|action item|need to|needs to|must|should|follow up|follow-up|deadline|assigned to|next step)\b|يجب|لازم|مطلوب|مهمة|متابعة|موعد/i;
const DECISION_RE = /\b(decided|decision|agreed|we will|we'll|approved|rejected)\b|قرر|قرار|اتفقنا|سنقوم/i;
const RISK_RE = /\b(risk|blocker|blocked|issue|problem|concern|delay)\b|خطر|مشكلة|تأخير|عائق/i;

export function extractiveSummary(text: string, count = 5): RankedSentence[] {
  const sentences = splitSentences(text);
  if (sentences.length <= count) {
    return sentences.map((sentence) => ({ sentence, score: 1 }));
  }

  const docs = sentences.map((sentence) => tokenize(sentence.text));
  const df = new Map<string, number>();
  for (const tokens of docs) {
    for (const term of new Set(tokens)) df.set(term, (df.get(term) ?? 0) + 1);
  }

  const scored = sentences.map((sentence, i) => {
    const tokens = docs[i]!;
    const tf = new Map<string, number>();
    for (const token of tokens) tf.set(token, (tf.get(token) ?? 0) + 1);
    let score = 0;
    for (const [term, freq] of tf) {
      const idf = Math.log((sentences.length + 1) / ((df.get(term) ?? 0) + 1)) + 1;
      score += (freq / tokens.length) * idf;
    }
    const positionBoost = i < 2 ? 0.18 : i === sentences.length - 1 ? 0.05 : 0;
    const lengthPenalty = sentence.text.length < 40 ? 0.7 : 1;
    return { sentence, score: (score + positionBoost) * lengthPenalty };
  });

  return scored
    .slice()
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.sentence.index - b.sentence.index);
}

export function extractKeywords(text: string, count = 10): Keyword[] {
  const sentences = splitSentences(text);
  const df = new Map<string, number>();
  const tf = new Map<string, number>();
  for (const sentence of sentences) {
    const tokens = tokenize(sentence.text);
    for (const token of tokens) tf.set(token, (tf.get(token) ?? 0) + 1);
    for (const token of new Set(tokens)) df.set(token, (df.get(token) ?? 0) + 1);
  }
  return [...tf.entries()]
    .map(([term, freq]) => ({
      term,
      score: freq * (Math.log((sentences.length + 1) / ((df.get(term) ?? 0) + 1)) + 1),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count);
}

export function extractActions(text: string): ActionItem[] {
  const items: ActionItem[] = [];
  for (const sentence of splitSentences(text)) {
    if (ACTION_RE.test(sentence.text)) items.push({ text: sentence.text, kind: "action" });
    else if (DECISION_RE.test(sentence.text)) items.push({ text: sentence.text, kind: "decision" });
    else if (RISK_RE.test(sentence.text)) items.push({ text: sentence.text, kind: "risk" });
  }
  return items;
}

export function readingStats(text: string): { words: number; sentences: number; minutes: number } {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const sentences = splitSentences(text).length;
  return { words, sentences, minutes: Math.max(1, Math.round(words / 220)) };
}
