import { Check } from 'lucide-react';
import type { Locale } from '@/lib/i18n';

const copy: Record<
  Locale,
  {
    label: string;
    steps: [string, string, string, string];
    creating: string;
    finishing: string;
  }
> = {
  ja: {
    label: '贈り物づくりの進み具合',
    steps: ['選ぶ', '文化を知る', '入力', '完成'],
    creating: '作成中',
    finishing: '仕上げ',
  },
  en: {
    label: 'Gift creation progress',
    steps: ['Choose', 'Culture', 'Details', 'Complete'],
    creating: 'Creating',
    finishing: 'Finish',
  },
  es: {
    label: 'Progreso del regalo',
    steps: ['Elegir', 'Cultura', 'Datos', 'Listo'],
    creating: 'Creando',
    finishing: 'Terminar',
  },
  pt: {
    label: 'Progresso do presente',
    steps: ['Escolher', 'Cultura', 'Dados', 'Pronto'],
    creating: 'Criando',
    finishing: 'Finalizar',
  },
  hi: {
    label: 'उपहार बनाने की प्रगति',
    steps: ['चुनें', 'संस्कृति', 'जानकारी', 'तैयार'],
    creating: 'बन रहा है',
    finishing: 'पूरा करें',
  },
};

export default function CreationProgress({
  locale,
  step,
  generating = false,
  complete = false,
}: {
  locale: Locale;
  step: 1 | 2 | 3 | 4;
  generating?: boolean;
  complete?: boolean;
}) {
  const t = copy[locale];
  return (
    <div className="creation-progress-band">
      <ol className="creation-progress" aria-label={t.label}>
        {t.steps.map((label, index) => {
          const number = index + 1;
          const finished = number < step || (number === 4 && complete);
          const current = number === step;
          const text =
            number === 4 && current
              ? generating
                ? t.creating
                : complete
                  ? label
                  : t.finishing
              : label;
          return (
            <li
              key={number}
              data-state={
                current ? 'current' : finished ? 'complete' : 'upcoming'
              }
              aria-current={current ? 'step' : undefined}
            >
              <span className="creation-progress-number" aria-hidden="true">
                {finished ? <Check size={14} strokeWidth={2.5} /> : number}
              </span>
              <span>{text}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
