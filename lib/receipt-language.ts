import { normalizeSpokenLanguage } from './spoken-language';

/** Only a private received copy may carry a proven first-recipient preference. */
export function receiptLanguage(metadata: string): string | undefined {
  const value: unknown = JSON.parse(metadata);
  return value && typeof value === 'object' && !Array.isArray(value)
    ? normalizeSpokenLanguage(
        (value as Record<string, unknown>).recipientSpokenLanguage,
      )
    : undefined;
}

export function privateReceiptMetadata(metadata: string, seeded: boolean) {
  const value = JSON.parse(metadata) as Record<string, unknown>;
  delete value.recipientSpokenLanguage;
  const language = seeded
    ? normalizeSpokenLanguage(value.spokenLanguage)
    : undefined;
  if (language) value.recipientSpokenLanguage = language;
  return { metadata: JSON.stringify(value), language };
}
