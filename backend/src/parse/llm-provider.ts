// One language model service. It only turns text into JSON. What the JSON
// means, and whether it is allowed, is decided by clean-output.ts.
export interface LlmProvider {
  name: 'gemini' | 'groq';
  // Resolves to whatever JSON the model wrote. Throws on a network error, a
  // non-200 answer, a timeout (through the signal) or text that is not JSON.
  complete(text: string, signal: AbortSignal): Promise<unknown>;
}
