'use client';
/* oxlint-disable next/no-img-element -- Generated artwork uses private Blob or capability media URLs. */
/* oxlint-disable react/react-compiler -- Media effects synchronize local synthesized audio with playback progress. */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Download, Pause, Play, RefreshCw, Volume2 } from 'lucide-react';
import type { Design } from '@/lib/gifts';
import type { Locale } from '@/lib/i18n';
import {
  makePipeRecipe,
  renderPipeWav,
  validPipeRecipe,
} from '@/lib/scotland-pipe';
import { nameMotif, panNotes, panTimeline } from '@/lib/trinidad-motif';
import { panWav, strikePan } from '@/lib/trinidad-pan-client';
import { speechChunks, speechHighlight } from '@/lib/trinidad-speech';

const copy = {
  en: {
    again: 'Again',
    play: 'Play the name melody',
    pause: 'Pause',
    save: 'Save sound',
    failed: 'Could not play the sound. Try again.',
    drawing: 'Watch the pattern unfold',
    single: 'One pattern',
    repeat: 'Unfold',
    wallpaper: 'Save wallpaper',
    open: 'Open this door',
    close: 'Close door',
    next: 'Next door',
    scene: 'Scene',
    story: 'Three story beats',
    choose: 'Choose the matching card',
    correct: 'A match!',
    wrong: 'Try another card',
    complete: 'All four found!',
    clue: 'Clue',
    sway: 'Make it sway',
    speech: 'Original Robber Talk',
    timing: 'Highlights show approximate playback progress.',
    touch: 'Tap a note',
    notes: 'Your name in notes',
    digital: 'A melody created by musubi with synthesized sound.',
    loading: 'Preparing your melody',
  },
  ja: {
    again: 'もう一度',
    play: '名前の旋律を聴く',
    pause: '一時停止',
    save: '音を保存',
    failed: '音を再生できませんでした。もう一度お試しください。',
    drawing: '模様が描かれるのを見る',
    single: '一枚',
    repeat: '広げる',
    wallpaper: '壁紙を保存',
    open: 'この扉を開く',
    close: '扉を閉じる',
    next: '次の扉へ',
    scene: '場面',
    story: '三つのシーン',
    choose: 'ヒントに合うカードを選ぶ',
    correct: '正解！',
    wrong: '別のカードを選んでみよう',
    complete: '4枚そろいました！',
    clue: 'ヒント',
    sway: '揺らしてみる',
    speech: 'オリジナルの口上',
    timing: '強調は再生の進み具合の目安です。',
    touch: '音面をタップ',
    notes: '名前から生まれた音',
    digital: 'musubiがつくった旋律とデジタル音源です。',
    loading: '音を用意しています',
  },
  es: {
    again: 'Otra vez',
    play: 'Escuchar la melodía del nombre',
    pause: 'Pausa',
    save: 'Guardar sonido',
    failed: 'No se pudo reproducir. Inténtalo de nuevo.',
    drawing: 'Ver cómo aparece el patrón',
    single: 'Un patrón',
    repeat: 'Desplegar',
    wallpaper: 'Guardar fondo',
    open: 'Abrir esta puerta',
    close: 'Cerrar puerta',
    next: 'Siguiente puerta',
    scene: 'Escena',
    story: 'Tres momentos',
    choose: 'Elige la tarjeta de la pista',
    correct: '¡Correcto!',
    wrong: 'Prueba otra tarjeta',
    complete: '¡Encontraste las cuatro!',
    clue: 'Pista',
    sway: 'Hazlo bailar',
    speech: 'Robber Talk original',
    timing: 'El resaltado indica el avance aproximado.',
    touch: 'Toca una nota',
    notes: 'Tu nombre en notas',
    digital: 'Melodía de musubi con sonido sintetizado.',
    loading: 'Preparando la melodía',
  },
  pt: {
    again: 'Outra vez',
    play: 'Ouvir a melodia do nome',
    pause: 'Pausar',
    save: 'Salvar som',
    failed: 'Não foi possível tocar. Tente novamente.',
    drawing: 'Ver o desenho surgir',
    single: 'Um padrão',
    repeat: 'Abrir',
    wallpaper: 'Salvar fundo',
    open: 'Abrir esta porta',
    close: 'Fechar porta',
    next: 'Próxima porta',
    scene: 'Cena',
    story: 'Três momentos',
    choose: 'Escolha a carta da pista',
    correct: 'Acertou!',
    wrong: 'Tente outra carta',
    complete: 'Encontrou as quatro!',
    clue: 'Pista',
    sway: 'Faça dançar',
    speech: 'Robber Talk original',
    timing: 'O destaque indica o progresso aproximado.',
    touch: 'Toque uma nota',
    notes: 'Seu nome em notas',
    digital: 'Melodia do musubi com som sintetizado.',
    loading: 'Preparando a melodia',
  },
  hi: {
    again: 'फिर से',
    play: 'नाम की धुन सुनें',
    pause: 'रोकें',
    save: 'ध्वनि सहेजें',
    failed: 'ध्वनि नहीं बज सकी। फिर कोशिश करें।',
    drawing: 'पैटर्न उभरते देखें',
    single: 'एक पैटर्न',
    repeat: 'फैलाएँ',
    wallpaper: 'वॉलपेपर सहेजें',
    open: 'यह दरवाज़ा खोलें',
    close: 'दरवाज़ा बंद करें',
    next: 'अगला दरवाज़ा',
    scene: 'दृश्य',
    story: 'तीन कथांश',
    choose: 'संकेत से मेल खाता कार्ड चुनें',
    correct: 'सही!',
    wrong: 'दूसरा कार्ड चुनें',
    complete: 'चारों मिल गए!',
    clue: 'संकेत',
    sway: 'झुलाएँ',
    speech: 'मौलिक रॉबर टॉक',
    timing: 'उभार ऑडियो की अनुमानित प्रगति दिखाता है।',
    touch: 'किसी सुर को छुएँ',
    notes: 'आपका नाम, सुरों में',
    digital: 'musubi की धुन और संश्लेषित ध्वनि।',
    loading: 'धुन तैयार हो रही है',
  },
} satisfies Record<Locale, Record<string, string>>;
type ArtworkDesign = Omit<Design, 'artPrompt'>;
export type InteractiveArtworkProps = {
  art: string;
  design: ArtworkDesign;
  name: string;
  locale: Locale;
  audio?: string | null;
  language?: string;
};
const Picture = ({ art, design }: { art: string; design: ArtworkDesign }) => (
  <img className="cultural-picture" src={art} alt={design.title} />
);

export function MehndiArtwork({
  art,
  design,
  locale,
}: InteractiveArtworkProps) {
  const [run, setRun] = useState(0),
    [drawing, setDrawing] = useState(false);
  return (
    <section className="cultural-mehndi">
      <div
        className={'cultural-reveal' + (drawing ? ' is-revealing' : '')}
        key={run}
      >
        <img
          className="cultural-picture"
          src={art}
          alt={design.title}
          onLoad={() => setDrawing(true)}
        />
      </div>
      <button
        className="text-action"
        type="button"
        onClick={() => {
          setDrawing(false);
          setRun((n) => n + 1);
        }}
      >
        <RefreshCw size={16} />
        {copy[locale].again}
      </button>
    </section>
  );
}
export function SariArtwork({
  art,
  design,
  locale,
  giftType = 'sari',
}: InteractiveArtworkProps & { giftType?: 'sari' | 'talavera' }) {
  const [repeat, setRepeat] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    t = copy[locale];
  async function save() {
    setBusy(true);
    setError(false);
    try {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error());
        image.src = art;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 1440;
      canvas.height = 1440;
      const context = canvas.getContext('2d');
      if (!context) throw new Error();
      for (let y = 0; y < 2; y++)
        for (let x = 0; x < 2; x++)
          context.drawImage(image, x * 720, y * 720, 720, 720);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) => (value ? resolve(value) : reject(new Error())),
          'image/png',
        ),
      );
      const url = URL.createObjectURL(blob),
        a = document.createElement('a');
      a.href = url;
      a.download = 'musubi-' + giftType + '-wallpaper.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className={
        giftType === 'talavera' ? 'cultural-talavera' : 'cultural-sari'
      }
    >
      <div className="cultural-controls">
        <button
          className="text-action"
          type="button"
          aria-pressed={!repeat}
          onClick={() => setRepeat(false)}
        >
          {t.single}
        </button>
        <button
          className="text-action"
          type="button"
          aria-pressed={repeat}
          onClick={() => setRepeat(true)}
        >
          {t.repeat}
        </button>
      </div>
      <div className={repeat ? 'cultural-repeat' : 'cultural-single'}>
        {(repeat ? [0, 1, 2, 3] : [0]).map((i) => (
          <img
            key={i}
            className="cultural-picture"
            src={art}
            alt={i === 0 ? design.title : ''}
          />
        ))}
      </div>
      <button
        className="text-action"
        type="button"
        disabled={busy}
        onClick={() => void save()}
      >
        <Download size={16} />
        {t.wallpaper}
      </button>
      {error && <p role="alert">{t.failed}</p>}
    </section>
  );
}
export function KaavadArtwork({
  art,
  design,
  locale,
  language,
}: InteractiveArtworkProps) {
  const [active, setActive] = useState(0),
    [opened, setOpened] = useState([false, false, false]),
    id = useId(),
    t = copy[locale],
    isOpen = opened[active];
  function door(value: boolean) {
    setOpened((current) =>
      current.map((open, i) => (i === active ? value : open)),
    );
  }
  return (
    <section className="cultural-kaavad">
      <div className={'cultural-kaavad-stage' + (isOpen ? ' is-open' : '')}>
        <img
          id={id}
          className="cultural-kaavad-scene"
          src={art}
          alt={design.cards?.[active]?.title || design.title}
          aria-hidden={!isOpen}
          style={{ left: `${-active * 100}%` }}
        />
        <button
          type="button"
          className="cultural-kaavad-doors"
          data-open={isOpen}
          onClick={() => door(true)}
          disabled={isOpen}
          tabIndex={isOpen ? -1 : 0}
          aria-hidden={isOpen}
          aria-label={`${t.open} · ${t.scene} ${active + 1}`}
          aria-expanded={isOpen}
          aria-controls={id}
        >
          <span />
          <span />
          <strong>{t.open}</strong>
        </button>
      </div>
      <nav className="cultural-scene-tabs" aria-label={t.scene}>
        {[0, 1, 2].map((i) => (
          <button
            className="text-action"
            type="button"
            key={i}
            aria-pressed={active === i}
            onClick={() => setActive(i)}
          >
            {i + 1}
            <span>{design.cards?.[i]?.title}</span>
          </button>
        ))}
      </nav>
      {isOpen && (
        <div className="cultural-story-copy" aria-live="polite">
          <p lang={language || locale}>{design.cards?.[active]?.clue}</p>
          <div className="cultural-controls">
            <button
              className="text-action"
              type="button"
              onClick={() => door(false)}
            >
              {t.close}
            </button>
            <button
              className="text-action"
              type="button"
              onClick={() => {
                if (active === 2) {
                  setActive(0);
                  setOpened([false, false, false]);
                } else setActive(active + 1);
              }}
            >
              {active === 2 ? t.again : t.next}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
export function BollywoodArtwork({
  art,
  design,
  locale,
  language,
}: InteractiveArtworkProps) {
  const [scene, setScene] = useState(0),
    cards = design.cards || [];
  return (
    <section className="cultural-bollywood">
      <Picture art={art} design={design} />
      {cards.length === 3 && (
        <div className="cultural-story-copy">
          <nav className="cultural-scene-tabs" aria-label={copy[locale].story}>
            {cards.map((card, i) => (
              <button
                className="text-action"
                type="button"
                key={i}
                aria-pressed={scene === i}
                onClick={() => setScene(i)}
              >
                {i + 1}
                <span>{card.title}</span>
              </button>
            ))}
          </nav>
          <p lang={language || locale} aria-live="polite">
            {cards[scene].clue}
          </p>
        </div>
      )}
    </section>
  );
}
function shuffled() {
  const order = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
export function LoteriaArtwork({
  art,
  design,
  locale,
  language,
}: InteractiveArtworkProps) {
  const [deck, setDeck] = useState([0, 1, 2, 3]),
    [matched, setMatched] = useState<number[]>([]),
    [notice, setNotice] = useState(''),
    [canSpeak, setCanSpeak] = useState(false),
    cards = design.cards || [],
    t = copy[locale];
  useEffect(() => {
    setDeck(shuffled());
    setCanSpeak('speechSynthesis' in window);
    return () => {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    };
  }, []);
  if (cards.length !== 4) return <Picture art={art} design={design} />;
  const complete = matched.length === 4,
    current = deck[matched.length];
  function speak() {
    if (!canSpeak || complete) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cards[current].clue);
    utterance.lang = {
      ja: 'ja-JP',
      en: 'en-US',
      es: 'es-MX',
      pt: 'pt-BR',
      hi: 'hi-IN',
    }[locale];
    window.speechSynthesis.speak(utterance);
  }
  return (
    <section className="cultural-loteria">
      <div className="cultural-loteria-board">
        <Picture art={art} design={design} />
        <div className="cultural-loteria-cells">
          {cards.map((card, index) => (
            <button
              key={index}
              type="button"
              aria-label={card.title}
              aria-pressed={matched.includes(index)}
              disabled={complete || matched.includes(index)}
              onClick={() => {
                if (index === current) {
                  setMatched((value) => [...value, index]);
                  setNotice(t.correct);
                } else setNotice(t.wrong);
              }}
            >
              {matched.includes(index) && (
                <span>
                  <Check size={25} />
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="cultural-story-copy" aria-live="polite">
        {complete ? (
          <>
            <h3>{t.complete}</h3>
            <button
              className="text-action"
              type="button"
              onClick={() => {
                setDeck(shuffled());
                setMatched([]);
                setNotice('');
              }}
            >
              {t.again}
            </button>
          </>
        ) : (
          <>
            <div className="cultural-controls">
              <span>
                {t.clue} {matched.length + 1}/4
              </span>
              {canSpeak && (
                <button
                  className="text-action"
                  type="button"
                  onClick={speak}
                  aria-label={t.play}
                >
                  <Volume2 size={18} />
                </button>
              )}
            </div>
            <p lang={language || locale}>{cards[current].clue}</p>
            <small>{t.choose}</small>
            <p>{notice}</p>
          </>
        )}
      </div>
    </section>
  );
}
export function MokoArtwork({ art, design, locale }: InteractiveArtworkProps) {
  const [sway, setSway] = useState(false);
  return (
    <section className="cultural-moko">
      <div className={sway ? 'cultural-sway' : ''}>
        <Picture art={art} design={design} />
      </div>
      <button
        type="button"
        className="text-action"
        aria-pressed={sway}
        onClick={() => setSway((value) => !value)}
      >
        <RefreshCw size={16} />
        {copy[locale].sway}
      </button>
    </section>
  );
}
export function BagpipeArtwork({
  art,
  design,
  name,
  locale,
}: InteractiveArtworkProps) {
  const recipe = useMemo(
      () => (validPipeRecipe(design.pipe) ? design.pipe : makePipeRecipe(name)),
      [design.pipe, name],
    ),
    audio = useRef<HTMLAudioElement | null>(null),
    url = useRef(''),
    [playing, setPlaying] = useState(false),
    [time, setTime] = useState(0),
    [error, setError] = useState(false),
    t = copy[locale];
  useEffect(
    () => () => {
      audio.current?.pause();
      if (audio.current) {
        audio.current.onended = null;
        audio.current.ontimeupdate = null;
      }
      audio.current = null;
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = '';
    },
    [recipe],
  );
  function sound() {
    if (!url.current) url.current = URL.createObjectURL(renderPipeWav(recipe));
    return url.current;
  }
  async function play() {
    setError(false);
    try {
      if (!audio.current) {
        audio.current = new Audio(sound());
        audio.current.onended = () => {
          setPlaying(false);
          setTime(recipe.duration);
        };
        audio.current.ontimeupdate = () =>
          setTime(audio.current?.currentTime || 0);
      }
      if (!audio.current.paused) {
        audio.current.pause();
        setPlaying(false);
        return;
      }
      if (audio.current.currentTime >= recipe.duration - 0.05)
        audio.current.currentTime = 0;
      await audio.current.play();
      setPlaying(true);
    } catch {
      setError(true);
      setPlaying(false);
    }
  }
  function save() {
    try {
      const a = document.createElement('a');
      a.href = sound();
      a.download = 'musubi-bagpipe-name.wav';
      a.click();
    } catch {
      setError(true);
    }
  }
  const active = playing
    ? recipe.notes.find(
        (note) => time >= note.start && time < note.start + note.duration,
      )?.letterIndex
    : undefined;
  return (
    <section className="cultural-bagpipe">
      <Picture art={art} design={design} />
      <div className="cultural-controls">
        <button
          type="button"
          className="primary"
          aria-pressed={playing}
          onClick={() => void play()}
        >
          {playing ? <Pause size={17} /> : <Play size={17} />}{' '}
          {playing ? t.pause : t.play}
        </button>
        <button
          type="button"
          className="text-action"
          onClick={save}
          aria-label={t.save}
        >
          <Download size={19} />
        </button>
      </div>
      <progress max={recipe.duration} value={time} aria-label={t.play} />
      <div className="cultural-note-letters">
        {recipe.letters.map((note, i) => (
          <span key={i} data-active={i === active}>
            <strong>{note.letter}</strong>
            <small>{note.label}</small>
          </span>
        ))}
      </div>
      <small>{t.digital}</small>
      {error && <p role="alert">{t.failed}</p>}
    </section>
  );
}
const notePositions = [
  [50, 17],
  [75, 27],
  [83, 52],
  [72, 76],
  [46, 84],
  [23, 73],
  [17, 47],
  [27, 25],
];
export function SteelpanArtwork({
  art,
  design,
  name,
  locale,
}: InteractiveArtworkProps) {
  const giver = design.pan?.giver || '',
    notes = nameMotif(name),
    timeline = panTimeline(name, giver),
    t = copy[locale];
  const [url, setUrl] = useState(''),
    [error, setError] = useState(false),
    [retry, setRetry] = useState(0),
    [time, setTime] = useState(-1),
    [playing, setPlaying] = useState(false),
    [flash, setFlash] = useState(-1),
    context = useRef<AudioContext | null>(null),
    flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let alive = true,
      object = '';
    setError(false);
    setUrl('');
    void panWav(name, giver)
      .then((blob) => {
        object = URL.createObjectURL(blob);
        if (alive) setUrl(object);
        else URL.revokeObjectURL(object);
      })
      .catch(() => {
        if (alive) setError(true);
      });
    return () => {
      alive = false;
      if (object) URL.revokeObjectURL(object);
    };
  }, [name, giver, retry]);
  useEffect(
    () => () => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
      if (context.current) void context.current.close().catch(() => {});
    },
    [],
  );
  const active = playing
      ? [...timeline].reverse().find((event) => event.at <= time)
      : undefined,
    activeMidi = flash >= 0 ? panNotes[flash].midi : active?.midi;
  function touch(index: number) {
    try {
      const Audio =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Audio) throw new Error();
      const audio =
        context.current?.state !== 'closed' && context.current
          ? context.current
          : new Audio();
      context.current = audio;
      void audio
        .resume()
        .then(() => strikePan(audio, panNotes[index].midi))
        .catch(() => setError(true));
      setFlash(index);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlash(-1), 600);
    } catch {
      setError(true);
    }
  }
  return (
    <section className="cultural-steelpan">
      <Picture art={art} design={design} />
      <div className="cultural-pan-face" aria-label={t.touch}>
        {panNotes.map((note, index) => (
          <button
            type="button"
            key={note.midi}
            aria-label={note.label}
            data-active={activeMidi === note.midi}
            onClick={() => touch(index)}
            style={{
              left: `${notePositions[index][0]}%`,
              top: `${notePositions[index][1]}%`,
            }}
          >
            {note.label}
          </button>
        ))}
      </div>
      {url ? (
        <>
          {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- Instrumental synthesis has no spoken content; the note mapping is displayed below. */}
          <audio
            controls
            preload="none"
            src={url}
            aria-label={t.play}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
          />
          <a
            className="text-action"
            href={url}
            download="musubi-steelpan-name.wav"
          >
            <Download size={16} />
            {t.save}
          </a>
        </>
      ) : error ? (
        <button
          type="button"
          className="text-action"
          onClick={() => setRetry((value) => value + 1)}
        >
          {t.failed}
        </button>
      ) : (
        <p>{t.loading}</p>
      )}
      <div className="cultural-note-letters" aria-label={t.notes}>
        {notes.map((note, index) => (
          <span
            key={index}
            data-active={active?.part === 'name' && active.index === index}
          >
            <strong>{note.char}</strong>
            <small>{note.label}</small>
          </span>
        ))}
      </div>
      <small>{t.digital}</small>
    </section>
  );
}
export function RobberArtwork({
  art,
  design,
  locale,
  language,
  audio,
}: InteractiveArtworkProps) {
  const timingId = useId();
  const [captionURL, setCaptionURL] = useState('');
  const text = design.performance?.text || design.meaning,
    chunks = speechChunks(text),
    [time, setTime] = useState(-1),
    [duration, setDuration] = useState(0),
    t = copy[locale],
    active = speechHighlight(chunks, time, duration);
  useEffect(() => {
    const seconds = Number.isFinite(duration) && duration > 0 ? duration : 60;
    const end = new Date(Math.round(seconds * 1000))
      .toISOString()
      .slice(11, 23);
    const caption = new Blob(
      [
        'WEBVTT\n\n00:00:00.000 --> ' +
          end +
          '\n' +
          text.replaceAll('-->', '→') +
          '\n',
      ],
      { type: 'text/vtt' },
    );
    const url = URL.createObjectURL(caption);
    setCaptionURL(url);
    return () => URL.revokeObjectURL(url);
  }, [text, duration]);
  return (
    <section className="cultural-robber">
      <Picture art={art} design={design} />
      {design.performance?.nickname && <h3>{design.performance.nickname}</h3>}
      {audio && (
        <audio
          controls
          preload="none"
          src={audio}
          aria-label={t.speech}
          onLoadedMetadata={(event) =>
            setDuration(event.currentTarget.duration)
          }
          onDurationChange={(event) =>
            setDuration(event.currentTarget.duration)
          }
          onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        >
          <track
            kind="captions"
            src={captionURL || undefined}
            srcLang={language || locale}
            label={t.speech}
            default
          />
        </audio>
      )}
      <fieldset
        className="cultural-robber-captions"
        lang={language || locale}
        aria-describedby={timingId}
      >
        <legend className="sr-only">{t.speech}</legend>
        <small id={timingId} className="sr-only">
          {t.timing}
        </small>
        {chunks.map((chunk, index) => (
          <span key={index} data-active={active === index}>
            {chunk}{' '}
          </span>
        ))}
      </fieldset>
    </section>
  );
}
