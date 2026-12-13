import { nameMotif, pcmWav } from './carnival-song';

/** New songs are assembled once, then this same finished Blob is saved and shared. */
export async function assembleCalypsoSong(
  voiceBlob: Blob,
  name: string,
): Promise<Blob> {
  try {
    const Offline =
      globalThis.OfflineAudioContext ||
      (
        globalThis as typeof globalThis & {
          webkitOfflineAudioContext?: typeof OfflineAudioContext;
        }
      ).webkitOfflineAudioContext;
    if (!Offline) throw new Error('Audio rendering is unavailable');
    const rate = 44100,
      duration = 30;
    const context = new Offline(2, rate * duration, rate);
    const voice = await context.decodeAudioData(await voiceBlob.arrayBuffer());
    if (
      !Number.isFinite(voice.duration) ||
      voice.duration < 26 ||
      voice.duration > 28
    )
      throw new Error('Incomplete vocals');
    const backing = context.createBufferSource(),
      gain = context.createGain();
    backing.buffer = voice;
    gain.gain.setValueAtTime(0.92, 3);
    gain.gain.setValueAtTime(0.92, 29.6);
    gain.gain.linearRampToValueAtTime(0, 30);
    backing.connect(gain);
    gain.connect(context.destination);
    backing.start(3, 0, Math.min(27, voice.duration));
    const notes = nameMotif(name);
    notes.forEach((note, index) => {
      const at = 0.08 + (index * 2.5) / Math.max(1, notes.length);
      const frequency = 440 * 2 ** ((note.midi - 69) / 12);
      for (const [ratio, volume] of [
        [1, 0.19],
        [2.01, 0.07],
        [3.04, 0.035],
      ]) {
        const oscillator = context.createOscillator(),
          envelope = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency * ratio;
        envelope.gain.setValueAtTime(0, at);
        envelope.gain.linearRampToValueAtTime(volume, at + 0.005);
        envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.62);
        oscillator.connect(envelope);
        envelope.connect(context.destination);
        oscillator.start(at);
        oscillator.stop(at + 0.65);
      }
    });
    const rendered = await context.startRendering();
    if (rendered.length !== rate * duration || rendered.numberOfChannels !== 2)
      throw new Error('Incomplete song');
    return pcmWav(
      [rendered.getChannelData(0), rendered.getChannelData(1)],
      rate,
      0,
      duration,
    );
  } catch {
    throw new Error('generation');
  }
}
