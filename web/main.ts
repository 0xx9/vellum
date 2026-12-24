import { extractActions, extractKeywords, extractiveSummary, readingStats } from "../src/analyze.ts";
import { loadBrowserEmbedder, type Embedder } from "../src/embed.ts";
import { generateGroundedAnswer, type LlmSettings } from "../src/llm.ts";
import { extractPdfText } from "../src/pdf.ts";
import { groundedAnswer, indexChunks, searchChunks, type IndexedChunk } from "../src/retrieve.ts";
import { deleteDoc, listDocs, saveDoc, type StoredDoc } from "../src/store.ts";
import { normalizeText, titleFromText } from "../src/text.ts";
import { SAMPLE_TEXT, SAMPLE_TITLE } from "./sample.ts";

const libraryEl = document.querySelector<HTMLUListElement>("#library")!;
const titleEl = document.querySelector<HTMLInputElement>("#title")!;
const editorEl = document.querySelector<HTMLTextAreaElement>("#editor")!;
const statusEl = document.querySelector<HTMLParagraphElement>("#model-status")!;
const fileEl = document.querySelector<HTMLInputElement>("#file")!;
const summaryEl = document.querySelector<HTMLOListElement>("#summary")!;
const keywordsEl = document.querySelector<HTMLDivElement>("#keywords")!;
const statsEl = document.querySelector<HTMLDivElement>("#stats")!;
const searchResultsEl = document.querySelector<HTMLDivElement>("#search-results")!;
const answerEl = document.querySelector<HTMLElement>("#answer")!;
const citationsEl = document.querySelector<HTMLDivElement>("#citations")!;
const actionsEl = document.querySelector<HTMLDivElement>("#actions")!;

let docs: StoredDoc[] = [];
let currentId: string | null = null;
let indexed: IndexedChunk[] = [];
let embedder: Embedder | null = null;

const SETTINGS_KEY = "vellum.settings";

void boot();

async function boot(): Promise<void> {
  restoreSettings();
  docs = await listDocs();
  if (docs.length === 0) {
    const sample = makeDoc(SAMPLE_TITLE, SAMPLE_TEXT);
    await saveDoc(sample);
    docs = [sample];
  }
  await openDoc(docs[0]!.id);
  bind();
}

function bind(): void {
  document.querySelector("#new-doc")!.addEventListener("click", () => void createDoc());
  document.querySelector("#save-doc")!.addEventListener("click", () => void persist());
  document.querySelector("#delete-doc")!.addEventListener("click", () => void removeCurrent());
  document.querySelector("#load-model")!.addEventListener("click", () => void ensureModel());
  document.querySelector("#save-settings")!.addEventListener("click", saveSettings);
  fileEl.addEventListener("change", () => void openFile());
  editorEl.addEventListener("input", () => {
    indexed = [];
    renderBrief();
    renderActions();
  });
  titleEl.addEventListener("input", () => {
    const doc = current();
    if (doc) doc.title = titleEl.value;
  });

  for (const tab of document.querySelectorAll<HTMLButtonElement>(".tab")) {
    tab.addEventListener("click", () => showTab(tab.dataset.tab ?? "read"));
  }

  document.querySelector("#search-form")!.addEventListener("submit", (event) => {
    event.preventDefault();
    void runSearch();
  });
  document.querySelector("#ask-form")!.addEventListener("submit", (event) => {
    event.preventDefault();
    void runAsk();
  });
}

async function createDoc(): Promise<void> {
  await persist();
  const doc = makeDoc("Untitled", "");
  await saveDoc(doc);
  docs = await listDocs();
  await openDoc(doc.id);
}

async function openDoc(id: string): Promise<void> {
  currentId = id;
  const doc = current();
  if (!doc) return;
  titleEl.value = doc.title;
  editorEl.value = doc.text;
  indexed = [];
  renderLibrary();
  renderBrief();
  renderActions();
  searchResultsEl.innerHTML = "";
  answerEl.textContent = "";
  citationsEl.innerHTML = "";
}

async function persist(): Promise<void> {
  const doc = current();
  if (!doc) return;
  doc.title = titleEl.value.trim() || titleFromText(editorEl.value);
  doc.text = editorEl.value;
  doc.updatedAt = Date.now();
  await saveDoc(doc);
  docs = await listDocs();
  renderLibrary();
}

async function removeCurrent(): Promise<void> {
  if (!currentId) return;
  await deleteDoc(currentId);
  docs = await listDocs();
  if (docs.length === 0) await createDoc();
  else await openDoc(docs[0]!.id);
}

async function openFile(): Promise<void> {
  const file = fileEl.files?.[0];
  if (!file) return;
  const text = file.type === "application/pdf" || file.name.endsWith(".pdf")
    ? await extractPdfText(file)
    : await file.text();
  await persist();
  const doc = makeDoc(file.name.replace(/\.[^.]+$/, ""), text);
  await saveDoc(doc);
  docs = await listDocs();
  await openDoc(doc.id);
  fileEl.value = "";
}

function renderLibrary(): void {
  libraryEl.innerHTML = docs
    .map(
      (doc) =>
        `<li><button data-id="${doc.id}" class="${doc.id === currentId ? "active" : ""}">${escapeHtml(doc.title)}</button></li>`,
    )
    .join("");
  for (const button of libraryEl.querySelectorAll("button")) {
    button.addEventListener("click", () => void openDoc(button.dataset.id!));
  }
}

function renderBrief(): void {
  const text = editorEl.value;
  const stats = readingStats(text);
  statsEl.innerHTML = `<span>${stats.words} words</span><span>${stats.sentences} sentences</span><span>${stats.minutes} min read</span>`;
  summaryEl.innerHTML = extractiveSummary(text, 5)
    .map((item) => `<li>${escapeHtml(item.sentence.text)}</li>`)
    .join("") || "<li>Add text to build a brief.</li>";
  keywordsEl.innerHTML = extractKeywords(text, 10)
    .map((item) => `<span>${escapeHtml(item.term)}</span>`)
    .join("");
}

function renderActions(): void {
  const items = extractActions(editorEl.value);
  actionsEl.innerHTML = items.length
    ? items.map((item) => `<article class="hit"><small>${item.kind}</small><p>${escapeHtml(item.text)}</p></article>`).join("")
    : `<article class="hit"><p>No action items, decisions, or risks found yet.</p></article>`;
}

async function runSearch(): Promise<void> {
  const query = document.querySelector<HTMLInputElement>("#search-q")!.value.trim();
  if (!query) return;
  const chunks = await ensureIndex();
  const queryVector = embedder ? (await embedder([query]))[0] : undefined;
  const hits = searchChunks(query, chunks, queryVector, 6);
  searchResultsEl.innerHTML = hits
    .map((hit) => `<article class="hit"><small>score ${hit.score.toFixed(3)}</small><p>${escapeHtml(hit.chunk.text)}</p></article>`)
    .join("");
}

async function runAsk(): Promise<void> {
  const query = document.querySelector<HTMLInputElement>("#ask-q")!.value.trim();
  if (!query) return;
  const chunks = await ensureIndex();
  const queryVector = embedder ? (await embedder([query]))[0] : undefined;
  const hits = searchChunks(query, chunks, queryVector, 4);
  citationsEl.innerHTML = hits
    .map((hit) => `<article class="hit"><small>passage ${hit.chunk.id} · ${hit.score.toFixed(3)}</small><p>${escapeHtml(hit.chunk.text)}</p></article>`)
    .join("");
  const settings = readSettings();
  if (settings.endpoint && settings.model) {
    answerEl.textContent = "Asking the configured model…";
    try {
      answerEl.textContent = await generateGroundedAnswer(
        settings,
        query,
        hits.map((hit) => hit.chunk.text),
      );
    } catch (err) {
      answerEl.textContent = `${err instanceof Error ? err.message : String(err)}\n\n${groundedAnswer(query, hits)}`;
    }
  } else {
    answerEl.textContent = groundedAnswer(query, hits);
  }
}

async function ensureIndex(): Promise<IndexedChunk[]> {
  if (indexed.length) return indexed;
  const text = normalizeText(editorEl.value);
  if (embedder) {
    statusEl.textContent = "Embedding document locally…";
    const chunks = indexChunks(text);
    const vectors = await embedder(chunks.map((chunk) => chunk.text));
    indexed = indexChunks(text, vectors);
    statusEl.textContent = "Semantic model ready.";
  } else {
    indexed = indexChunks(text);
    statusEl.textContent = "Using lexical vectors. Load the semantic model for meaning-based search.";
  }
  return indexed;
}

async function ensureModel(): Promise<void> {
  try {
    embedder = await loadBrowserEmbedder((message) => {
      statusEl.textContent = message;
    });
    indexed = [];
    await ensureIndex();
  } catch (err) {
    statusEl.textContent = err instanceof Error ? err.message : String(err);
  }
}

function showTab(name: string): void {
  for (const tab of document.querySelectorAll<HTMLButtonElement>(".tab")) {
    tab.classList.toggle("active", tab.dataset.tab === name);
  }
  for (const panel of document.querySelectorAll<HTMLElement>(".panel")) {
    panel.classList.toggle("hidden", panel.id !== `tab-${name}`);
  }
  if (name === "brief") renderBrief();
  if (name === "actions") renderActions();
}

function current(): StoredDoc | undefined {
  return docs.find((doc) => doc.id === currentId);
}

function makeDoc(title: string, text: string): StoredDoc {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title,
    text,
    createdAt: now,
    updatedAt: now,
  };
}

function readSettings(): LlmSettings {
  return {
    endpoint: document.querySelector<HTMLInputElement>("#endpoint")!.value.trim(),
    apiKey: document.querySelector<HTMLInputElement>("#apikey")!.value.trim(),
    model: document.querySelector<HTMLInputElement>("#model")!.value.trim(),
  };
}

function saveSettings(): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(readSettings()));
  statusEl.textContent = "Settings saved in this browser.";
}

function restoreSettings(): void {
  const raw = localStorage.getItem(SETTINGS_KEY);
  if (!raw) return;
  const settings = JSON.parse(raw) as LlmSettings;
  document.querySelector<HTMLInputElement>("#endpoint")!.value = settings.endpoint ?? "";
  document.querySelector<HTMLInputElement>("#apikey")!.value = settings.apiKey ?? "";
  document.querySelector<HTMLInputElement>("#model")!.value = settings.model ?? "";
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
