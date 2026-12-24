import { chunkText, type Chunk } from "./text.ts";
import { lexicalVector, rankBySimilarity } from "./vector.ts";

export interface IndexedChunk extends Chunk {
  vector: Float32Array;
}

export interface Hit {
  chunk: IndexedChunk;
  score: number;
}

export function indexChunks(text: string, vectors?: Float32Array[]): IndexedChunk[] {
  const chunks = chunkText(text);
  return chunks.map((chunk, i) => ({
    ...chunk,
    vector: vectors?.[i] ?? lexicalVector(chunk.text),
  }));
}

export function searchChunks(query: string, chunks: IndexedChunk[], queryVector?: Float32Array, limit = 5): Hit[] {
  const vector = queryVector ?? lexicalVector(query);
  return rankBySimilarity(vector, chunks, limit).map((item) => ({
    chunk: item,
    score: item.score,
  }));
}

export function groundedAnswer(query: string, hits: Hit[]): string {
  if (hits.length === 0 || hits[0]!.score < 0.05) {
    return `No strong passage matched “${query}”. Try a more specific question.`;
  }
  const lines = hits
    .filter((hit) => hit.score >= 0.08)
    .slice(0, 3)
    .map((hit, i) => `${i + 1}. ${hit.chunk.text}`);
  return [`Closest passages for “${query}”:`, ...lines].join("\n\n");
}
