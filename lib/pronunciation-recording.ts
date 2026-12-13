import type {
  PronunciationSpeechError,
  PronunciationSpeechStatus,
} from './pronunciation-speech';
import {
  PRONUNCIATION_MAX_BYTES,
  PRONUNCIATION_RECORDING_MS,
  pronunciationAudioType,
  pronunciationMimeTypes,
} from './pronunciation-audio';
export type PronunciationRecorder = Pick<
  MediaRecorder,
  | 'state'
  | 'mimeType'
  | 'start'
  | 'stop'
  | 'ondataavailable'
  | 'onstop'
  | 'onerror'
>;
export type PronunciationRecorderConstructor = {
  new (
    stream: MediaStream,
    options?: MediaRecorderOptions,
  ): PronunciationRecorder;
  isTypeSupported?: (type: string) => boolean;
};
type Options = {
  language: string;
  maxLength?: number;
  onText: (text: string) => void;
  onStatus?: (status: PronunciationSpeechStatus) => void;
  onError?: (error: PronunciationSpeechError) => void;
  transcribe: (
    audio: Blob,
    language: string,
    durationMs: number,
    signal: AbortSignal,
  ) => Promise<string>;
  getStream?: () => Promise<MediaStream>;
  recorderConstructor?: PronunciationRecorderConstructor | null;
  now?: () => number;
};
type Session = {
  controller: AbortController;
  stream?: MediaStream;
  recorder?: PronunciationRecorder;
  chunks: Blob[];
  bytes: number;
  started: number;
  stopping: boolean;
  timer?: ReturnType<typeof setTimeout>;
  watchdog?: ReturnType<typeof setTimeout>;
};
function microphoneError(error: unknown): PronunciationSpeechError {
  const name = error instanceof Error ? error.name : '';
  if (
    ['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(name)
  )
    return 'not-allowed';
  if (
    [
      'NotFoundError',
      'NotReadableError',
      'TrackStartError',
      'OverconstrainedError',
    ].includes(name)
  )
    return 'audio-capture';
  return 'failed';
}
/** Browser recording avoids the separate, unreliable Web Speech network connection. */
export function createPronunciationRecording(options: Options) {
  let active: Session | undefined,
    disposed = false;
  const now = options.now || Date.now;
  const current = (session: Session) => active === session && !disposed;
  function release(session: Session) {
    if (active !== session) return false;
    active = undefined;
    if (session.timer !== undefined) clearTimeout(session.timer);
    if (session.watchdog !== undefined) clearTimeout(session.watchdog);
    session.controller.abort();
    const recorder = session.recorder;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      try {
        if (recorder.state !== 'inactive') recorder.stop();
      } catch {
        /* Already disconnected. */
      }
    }
    for (const track of session.stream?.getTracks() || []) track.stop();
    session.chunks = [];
    return true;
  }
  function finish(
    session: Session,
    error?: PronunciationSpeechError,
    text?: string,
  ) {
    if (!release(session) || disposed) return;
    if (text !== undefined) options.onText(text);
    if (!disposed && error) options.onError?.(error);
    if (!disposed && !active) options.onStatus?.('idle');
  }
  function stopRecording(session: Session) {
    if (!current(session) || session.stopping) return;
    if (!session.recorder) {
      finish(session);
      return;
    }
    session.stopping = true;
    options.onStatus?.('stopping');
    if (session.timer !== undefined) clearTimeout(session.timer);
    // A broken recorder must not leave the microphone running forever.
    session.watchdog = setTimeout(() => finish(session, 'timeout'), 5_000);
    try {
      session.recorder.stop();
    } catch (error) {
      finish(session, microphoneError(error));
    }
  }
  async function record(
    session: Session,
    Constructor: PronunciationRecorderConstructor,
    getStream: () => Promise<MediaStream>,
  ) {
    let stream: MediaStream;
    try {
      stream = await getStream();
    } catch (error) {
      if (current(session)) finish(session, microphoneError(error));
      return;
    }
    if (!current(session)) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    session.stream = stream;
    if (session.watchdog !== undefined) clearTimeout(session.watchdog);
    try {
      const type = pronunciationMimeTypes.find((mime) =>
        Constructor.isTypeSupported?.(mime),
      );
      const recorder = new Constructor(
        stream,
        type ? { mimeType: type, audioBitsPerSecond: 64_000 } : undefined,
      );
      if (!pronunciationAudioType(recorder.mimeType || type || '')) {
        finish(session, 'unsupported');
        return;
      }
      session.recorder = recorder;
      recorder.ondataavailable = (event) => {
        if (!current(session) || !event.data.size) return;
        session.bytes += event.data.size;
        if (session.bytes > PRONUNCIATION_MAX_BYTES) {
          finish(session, 'too-long');
          return;
        }
        session.chunks.push(event.data);
      };
      recorder.onerror = () => finish(session, 'audio-capture');
      recorder.onstop = () => {
        if (!current(session)) return;
        if (session.timer !== undefined) clearTimeout(session.timer);
        if (session.watchdog !== undefined) clearTimeout(session.watchdog);
        for (const track of stream.getTracks()) track.stop();
        const elapsed = now() - session.started;
        if (elapsed < 150 || !session.bytes) {
          finish(session, 'no-speech');
          return;
        }
        // Backgrounded/paused timers must never upload an unexpectedly long clip.
        if (elapsed > 15_000) {
          finish(session, 'too-long');
          return;
        }
        options.onStatus?.('stopping');
        const audio = new Blob(session.chunks, {
          type: (recorder.mimeType || type || '').split(';')[0],
        });
        session.chunks = [];
        session.watchdog = setTimeout(() => finish(session, 'timeout'), 30_000);
        void options
          .transcribe(
            audio,
            options.language,
            elapsed,
            session.controller.signal,
          )
          .then(
            (text) => {
              if (!current(session)) return;
              const name = text.trim();
              if (!name) finish(session, 'no-speech');
              else if (name.length > (options.maxLength ?? 80))
                finish(session, 'too-long');
              else finish(session, undefined, name);
            },
            (error: unknown) => {
              if (!current(session)) return;
              const code = error instanceof Error ? error.message : '';
              if (code === 'cancelled') finish(session);
              else
                finish(
                  session,
                  [
                    'no-speech',
                    'too-long',
                    'timeout',
                    'limit',
                    'unsupported',
                  ].includes(code)
                    ? (code as PronunciationSpeechError)
                    : [
                          'missing',
                          'connection',
                          'authorization',
                          'provider',
                          'transient',
                          'profile',
                        ].includes(code)
                      ? 'unavailable'
                      : code === 'audio'
                        ? 'failed'
                        : 'network',
                );
            },
          );
      };
      session.started = now();
      recorder.start();
      if (!current(session)) return;
      options.onStatus?.('listening');
      session.timer = setTimeout(
        () => stopRecording(session),
        PRONUNCIATION_RECORDING_MS,
      );
    } catch (error) {
      if (current(session)) finish(session, microphoneError(error));
    }
  }
  return {
    start(): boolean {
      if (disposed || active) return false;
      const Constructor =
        options.recorderConstructor === undefined
          ? globalThis.MediaRecorder
          : options.recorderConstructor;
      const getStream =
        options.getStream ||
        (typeof navigator !== 'undefined' &&
        navigator.mediaDevices?.getUserMedia
          ? () =>
              navigator.mediaDevices.getUserMedia({
                audio: {
                  channelCount: 1,
                  echoCancellation: true,
                  noiseSuppression: true,
                },
                video: false,
              })
          : undefined);
      if (!Constructor || !getStream) {
        options.onError?.('unsupported');
        return false;
      }
      const session: Session = {
        controller: new AbortController(),
        chunks: [],
        bytes: 0,
        started: 0,
        stopping: false,
      };
      active = session;
      options.onStatus?.('starting');
      if (!current(session)) return false;
      session.watchdog = setTimeout(() => finish(session, 'timeout'), 15_000);
      void record(session, Constructor, getStream);
      return true;
    },
    stop() {
      if (active && !disposed) stopRecording(active);
    },
    abort() {
      if (active && release(active) && !disposed) options.onStatus?.('idle');
    },
    dispose() {
      disposed = true;
      if (active) release(active);
    },
  };
}
