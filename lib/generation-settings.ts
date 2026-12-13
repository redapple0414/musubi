export function generationSettings() {
  const textModel = process.env.OPENAI_TEXT_MODEL || 'gpt-6.1-sol';
  const imageModel = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2';
  const configured = process.env.OPENAI_IMAGE_QUALITY;
  const imageQuality =
    configured === 'low' || configured === 'high' ? configured : 'medium';
  const reasoning = textModel.startsWith('gpt-6-luna') ? 'none' : 'low';
  return { textModel, imageModel, imageQuality, reasoning } as const;
}
