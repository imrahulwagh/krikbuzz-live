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
  return url === localURL ? { response_format: { type: "json_object" } } : {};
}
