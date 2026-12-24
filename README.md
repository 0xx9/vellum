# Vellum

A private AI desk for documents. Paste notes, open a Markdown file, or drop in a PDF. Vellum summarizes the text, extracts actions, searches by meaning, and answers questions with cited passages.

**Live desk:** https://0xx9.github.io/vellum/

Your documents stay in the browser. The default path needs no account and no API key.

## Why it exists

Most AI writing tools ask you to upload the file first. Vellum does the useful part locally:

- extractive briefs and keywords
- action, decision, and risk detection
- semantic search with a local MiniLM embedding model
- grounded answers that point back to the source passages
- optional OpenAI-compatible endpoint if you want a generated answer

If you never load a model, search still works with lexical vectors. If you load MiniLM, queries can match meaning even when the wording changes.

## Use it

```bash
npm install
npm test
npm run dev
```

1. Open the desk.
2. Paste a document or open a `.txt`, `.md`, or `.pdf` file.
3. Read the brief, then search or ask.
4. Load the semantic model when you want embedding search.
5. Optionally add a local or hosted OpenAI-compatible endpoint.

## Privacy

- Library storage uses IndexedDB in the current browser.
- The embedding model is downloaded once, then run on device.
- An API key, if you add one, is stored only in `localStorage`.
- Vellum has no backend.

## Architecture

```
document
  → sentence split / chunking
  → extractive brief + action scan
  → lexical vectors or MiniLM embeddings
  → ranked passages
  → cited answer, or optional grounded generation
```

## License

MIT
