export type PronunciationSpeechStatus =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'stopping';

export type PronunciationSpeechError =
  | 'unsupported'
  | 'limit'
  | 'unavailable'
  | 'not-allowed'
  | 'audio-capture'
  | 'network'
  | 'no-speech'
  | 'no-match'
  | 'language-not-supported'
  | 'too-long'
  | 'timeout'
  | 'failed';

type RecognitionResult = {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: { readonly transcript: string };
};

type RecognitionResultEvent = {
  readonly resultIndex: number;
  readonly results: ArrayLike<RecognitionResult>;
};

// Keep the browser's prefixed implementation usable without an ambient type shim.
export type PronunciationSpeechRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: ((event: { readonly error: string }) => void) | null;
  onnomatch: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

export type SpeechRecognitionConstructor =
  new () => PronunciationSpeechRecognition;

export function getSpeechRecognitionConstructor(
  scope: unknown,
): SpeechRecognitionConstructor | null {
  if (!scope || (typeof scope !== 'object' && typeof scope !== 'function'))
    return null;
  const browser = scope as Record<string, unknown>;
  for (const constructor of [
    browser.SpeechRecognition,
    browser.webkitSpeechRecognition,
  ]) {
    if (typeof constructor === 'function')
      return constructor as SpeechRecognitionConstructor;
  }
  return null;
}

type SpeechOptions = {
  language: string;
  recognitionConstructor?: SpeechRecognitionConstructor | null;
  onText: (text: string) => void;
  onStatus?: (status: PronunciationSpeechStatus) => void;
  onError?: (error: PronunciationSpeechError) => void;
  maxLength?: number;
  timeoutMs?: number;
};

type Session = {
  recognition: PronunciationSpeechRecognition;
  stopping: boolean;
  timer?: ReturnType<typeof setTimeout>;
};

function recognitionError(error: string): PronunciationSpeechError {
  switch (error) {
    case 'not-allowed':
    case 'service-not-allowed':
    case 'NotAllowedError':
    case 'SecurityError':
      return 'not-allowed';
    case 'audio-capture':
    case 'NotFoundError':
      return 'audio-capture';
    case 'network':
    case 'NetworkError':
      return 'network';
    case 'no-speech':
    case 'language-not-supported':
      return error;
    default:
      return 'failed';
  }
}

/** One short dictation at a time. Only final text leaves this controller. */
export function createPronunciationSpeech(options: SpeechOptions) {
  const maxLength = options.maxLength ?? 80;
  const timeoutMs = options.timeoutMs ?? 15_000;
  let active: Session | undefined;
  let disposed = false;

  function release(session: Session) {
    if (active !== session) return false;
    // Invalidate before abort: browser events already queued must not overwrite typing.
    active = undefined;
    if (session.timer !== undefined) clearTimeout(session.timer);
    const recognition = session.recognition;
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onnomatch = null;
    recognition.onend = null;
    try {
      recognition.abort();
    } catch {
      // Some implementations throw when the recognizer has already disconnected.
    }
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
    // A consumer callback may already have started a new recognition session.
    if (!disposed && !active) options.onStatus?.('idle');
  }

  return {
    start(): boolean {
      if (disposed || active) return false;
      const Constructor =
        options.recognitionConstructor === undefined
          ? getSpeechRecognitionConstructor(globalThis)
          : options.recognitionConstructor;
      if (!Constructor) {
        options.onError?.('unsupported');
        return false;
      }
      let recognition: PronunciationSpeechRecognition;
      try {
        recognition = new Constructor();
        recognition.lang = options.language;
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
      } catch (error) {
        options.onError?.(
          recognitionError(error instanceof Error ? error.name : ''),
        );
        return false;
      }
      const session: Session = { recognition, stopping: false };
      active = session;
      recognition.onstart = () => {
        if (active === session && !session.stopping && !disposed)
          options.onStatus?.('listening');
      };
      recognition.onresult = (event) => {
        if (active !== session || disposed) return;
        for (
          let index = event.resultIndex;
          index < event.results.length;
          index++
        ) {
          const result = event.results[index];
          if (!result.isFinal) continue;
          const text = result[0]?.transcript.trim() || '';
          if (!text) finish(session, 'no-match');
          else if (text.length > maxLength) finish(session, 'too-long');
          else finish(session, undefined, text);
          return;
        }
      };
      recognition.onerror = (event) =>
        finish(session, recognitionError(event.error));
      recognition.onnomatch = () => finish(session, 'no-match');
      recognition.onend = () => finish(session, 'no-match');
      session.timer = setTimeout(() => finish(session, 'timeout'), timeoutMs);
      options.onStatus?.('starting');
      if (active !== session || disposed) return false;
      try {
        recognition.start();
        return true;
      } catch (error) {
        finish(
          session,
          recognitionError(error instanceof Error ? error.name : ''),
        );
        return false;
      }
    },
    stop(): void {
      const session = active;
      if (!session || disposed || session.stopping) return;
      session.stopping = true;
      options.onStatus?.('stopping');
      if (active !== session || disposed) return;
      try {
        // stop keeps the final result; abort deliberately discards it.
        session.recognition.stop();
      } catch (error) {
        finish(
          session,
          recognitionError(error instanceof Error ? error.name : ''),
        );
      }
    },
    abort(): void {
      if (active && release(active) && !disposed) options.onStatus?.('idle');
    },
    dispose(): void {
      disposed = true;
      if (active) release(active);
    },
  };
}
