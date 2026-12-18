/** The Claude models the admin can put behind the assistant. Safe to import in the browser. */
export const ASSISTANT_MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", note: "Recommended. Strong answers at a moderate price." },
  { id: "claude-fable-5-2", label: "Claude Fable 5.2", note: "The most capable. About twice the price of Opus, and slower." },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", note: "Faster, about half the price of Opus." },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", note: "Fastest and cheapest. Weaker on hard questions." },
] as const;

export const DEFAULT_ASSISTANT_MODEL = "claude-opus-5-5";

export function assistantModel(value: unknown): string {
  return ASSISTANT_MODELS.some((m) => m.id === value) ? (value as string) : DEFAULT_ASSISTANT_MODEL;
}
