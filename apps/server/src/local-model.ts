export const localURL = "http://127.0.0.1:11434/v1/chat/completions";
export const localModel = "qwen2.5:1.5b";
export function useLocalModel() {
  for (const prefix of ["AI", "MODERATION"]) {
    process.env[prefix + "_URL"] = localURL;
    process.env[prefix + "_MODEL"] = localModel;
    delete process.env[prefix + "_KEY"];
  }
}
export function jsonMode(url: string) {
  const format = { response_format: { type: "json_object" } };
  if (url === localURL) return format;
  if (url.startsWith("https://api.cloudflare.com/"))
    return { ...format, chat_template_kwargs: { enable_thinking: false } };
  return {};
}

// Accept one JSON document only. Never extract an answer from arbitrary prose.
export function parseModelJSON(content: unknown) {
  if (typeof content !== "string") throw new SyntaxError("Missing model text");
  const text = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text);
  return JSON.parse(fenced?.[1] ?? text);
}
