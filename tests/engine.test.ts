import { describe, expect, it } from "vitest";
import { extractActions, extractKeywords, extractiveSummary } from "../src/analyze.ts";
import { groundedAnswer, indexChunks, searchChunks } from "../src/retrieve.ts";
import { chunkText, splitSentences } from "../src/text.ts";
import { cosine, lexicalVector } from "../src/vector.ts";

const NOTES = `
The team agreed to ship the private beta on 14 March.
Mina needs to finish the import flow before Friday.
Uploading customer files to a shared model is a risk.
Search quality is weaker on mixed Arabic-English pages.
We will revisit the desktop wrapper after the beta.
`;

describe("vellum engine", () => {
  it("splits sentences", () => {
    expect(splitSentences("One. Two! Three?").map((s) => s.text)).toEqual(["One.", "Two!", "Three?"]);
  });

  it("chunks long text with overlap", () => {
    const text = Array.from({ length: 20 }, (_, i) => `Sentence number ${i} talks about documents.`).join(" ");
    const chunks = chunkText(text, 120, 1);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]!.text.length).toBeLessThanOrEqual(140);
  });

  it("builds an extractive summary from the source", () => {
    const summary = extractiveSummary(NOTES, 3);
    expect(summary).toHaveLength(3);
    expect(summary.every((item) => NOTES.includes(item.sentence.text.replace(/\.$/, "")) || NOTES.includes(item.sentence.text))).toBe(true);
  });

  it("extracts keywords and actions", () => {
    expect(extractKeywords(NOTES, 5).length).toBeGreaterThan(0);
    const actions = extractActions(NOTES);
    expect(actions.some((item) => item.kind === "action")).toBe(true);
    expect(actions.some((item) => item.kind === "risk")).toBe(true);
  });

  it("ranks related passages above unrelated ones", () => {
    const left = "Quantization stores weights in fewer bits so a model fits in less memory.";
    const right = "Rosemary and thyme survive a hard frost outdoors in the garden.";
    const chunks = [
      { id: "c0", text: left, start: 0, end: left.length, sentenceStart: 0, sentenceEnd: 0, vector: lexicalVector(left) },
      { id: "c1", text: right, start: 0, end: right.length, sentenceStart: 1, sentenceEnd: 1, vector: lexicalVector(right) },
    ];
    const hits = searchChunks("store model weights in fewer bits", chunks, undefined, 2);
    expect(hits[0]!.chunk.text.toLowerCase()).toContain("quantization");
    expect(hits[0]!.score).toBeGreaterThan(hits[1]!.score);
  });

  it("returns a grounded answer from retrieved passages", () => {
    const chunks = indexChunks(NOTES);
    const hits = searchChunks("when is the beta", chunks);
    expect(groundedAnswer("when is the beta", hits)).toContain("14 March");
  });

  it("computes cosine similarity", () => {
    const a = lexicalVector("private document search");
    const b = lexicalVector("private document search");
    const c = lexicalVector("tomato garden soil");
    expect(cosine(a, b)).toBeGreaterThan(0.99);
    expect(cosine(a, c)).toBeLessThan(cosine(a, b));
  });
});
