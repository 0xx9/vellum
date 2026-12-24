export interface LlmSettings {
  endpoint: string;
  apiKey: string;
  model: string;
}

export async function generateGroundedAnswer(
  settings: LlmSettings,
  question: string,
  passages: string[],
): Promise<string> {
  const endpoint = settings.endpoint.replace(/\/$/, "");
  const response = await fetch(`${endpoint}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(settings.apiKey ? { Authorization: `Bearer ${settings.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: settings.model,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "Answer only from the provided passages. If the passages do not contain the answer, say so. Quote short evidence and keep the answer concise.",
        },
        {
          role: "user",
          content: `Question: ${question}\n\nPassages:\n${passages.map((p, i) => `[${i + 1}] ${p}`).join("\n\n")}`,
        },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(`Model request failed (${response.status}).`);
  }
  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("The model returned an empty answer.");
  return text;
}
