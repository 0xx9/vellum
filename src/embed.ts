export type Embedder = (texts: string[]) => Promise<Float32Array[]>;

let embedderPromise: Promise<Embedder> | null = null;

export async function loadBrowserEmbedder(
  onProgress?: (message: string) => void,
): Promise<Embedder> {
  if (!embedderPromise) {
    embedderPromise = (async () => {
      onProgress?.("Loading the local embedding model…");
      const { pipeline } = await import("@huggingface/transformers");
      const extractor = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", {
        dtype: "q8",
        progress_callback: (event: { status?: string; file?: string; progress?: number }) => {
          if (event.status === "progress" && event.file) {
            const pct = event.progress ? ` ${Math.round(event.progress)}%` : "";
            onProgress?.(`Downloading ${event.file}${pct}`);
          }
        },
      });
      onProgress?.("Embedding model ready.");
      return async (texts: string[]) => {
        const vectors: Float32Array[] = [];
        for (const text of texts) {
          const output = await extractor(text, { pooling: "mean", normalize: true });
          vectors.push(Float32Array.from(output.data as Float32Array));
        }
        return vectors;
      };
    })();
  }
  return embedderPromise;
}
