import { panTimeline } from './trinidad-motif';
/** Synthesized pitched-metal voice; it is not an authentic recorded pan sample. */
export function strikePan(
  context: BaseAudioContext,
  midi: number,
  at = context.currentTime + 0.005,
) {
  for (const [ratio, volume] of [
    [1, 0.18],
    [2.01, 0.065],
    [3.04, 0.025],
  ]) {
    const tone = context.createOscillator(),
      gain = context.createGain();
    tone.type = 'sine';
    tone.frequency.value = 440 * 2 ** ((midi - 69) / 12) * ratio;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.62);
    tone.connect(gain);
    gain.connect(context.destination);
    tone.start(at);
    tone.stop(at + 0.65);
  }
}
export async function panWav(name: string, giver = '') {
  const context = new OfflineAudioContext(1, 44100 * 10, 44100);
  for (const event of panTimeline(name, giver))
    strikePan(context, event.midi, event.at);
  const rendered = await context.startRendering(),
    samples = rendered.getChannelData(0),
    bytes = new ArrayBuffer(44 + samples.length * 2),
    view = new DataView(bytes);
  const word = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++)
      view.setUint8(at + i, text.charCodeAt(i));
  };
  word(0, 'RIFF');
  view.setUint32(4, bytes.byteLength - 8, true);
  word(8, 'WAVE');
  word(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 44100, true);
  view.setUint32(28, 88200, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  word(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++)
    view.setInt16(
      44 + i * 2,
      Math.max(-1, Math.min(1, samples[i])) * 32767,
      true,
    );
  return new Blob([bytes], { type: 'audio/wav' });
}
