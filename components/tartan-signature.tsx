'use client';
import { nameThreadBands } from '@/lib/gifts';
import type { Locale } from '@/lib/i18n';

export const weaveCopy = {
  en: {
    title: 'Your names, woven in',
    detail:
      'Letters shape stripe widths; favourite things give each name its colour. Verified clan reference colours, when available, appear only as fine connecting lines.',
    end: 'End of name',
    tail: 'Remaining letters',
    recipient: 'Their name',
    giver: 'Your name',
  },
  ja: {
    title: '二人の名前が、縞になる',
    detail:
      '文字が縞の幅に、好きなものがそれぞれの色に。確認できたクランの参考色があるときだけ、細いラインに取り入れます。',
    end: '名前の終わり',
    tail: '残りの文字',
    recipient: '相手の名前',
    giver: 'あなたの名前',
  },
  es: {
    title: 'Vuestros nombres, tejidos',
    detail:
      'Las letras dan ancho a las rayas; vuestros gustos les dan color. Los colores de referencia del clan, cuando están verificados, aparecen solo en líneas finas.',
    end: 'Fin del nombre',
    tail: 'Letras restantes',
    recipient: 'Su nombre',
    giver: 'Tu nombre',
  },
  pt: {
    title: 'Seus nomes, entrelaçados',
    detail:
      'As letras definem a largura das listras; seus gostos dão as cores. Quando verificadas, as cores de referência do clã aparecem apenas em linhas finas.',
    end: 'Fim do nome',
    tail: 'Letras restantes',
    recipient: 'Nome da pessoa',
    giver: 'Seu nome',
  },
  hi: {
    title: 'बुनाई में आप दोनों के नाम',
    detail:
      'अक्षर धारियों की चौड़ाई और पसंद उनके रंग तय करती है। कबीले के संदर्भ रंग सत्यापित होने पर ही बारीक रेखाओं में जुड़ते हैं।',
    end: 'नाम का अंत',
    tail: 'बाकी अक्षर',
    recipient: 'उनका नाम',
    giver: 'आपका नाम',
  },
};
export function TartanSignature({
  name,
  giver,
  colorA,
  colorB,
  locale,
  compact = false,
}: {
  name: string;
  giver: string;
  colorA: string;
  colorB: string;
  locale: Locale;
  compact?: boolean;
}) {
  const t = weaveCopy[locale];
  return (
    <section
      className={'tartan-signature' + (compact ? ' compact' : '')}
      aria-label={t.title}
    >
      {!compact && <h3>{t.title}</h3>}
      <div className="signature-pair">
        {[
          { name, color: colorA, label: t.recipient },
          { name: giver, color: colorB, label: t.giver },
        ].map((person, index) => (
          <div className="signature-name" key={index}>
            <span>
              <i style={{ background: person.color }} />
              {person.name || person.label}
            </span>
            <div className="signature-bands">
              {nameThreadBands(person.name).map((band, i) => (
                <span
                  key={i}
                  style={{ flex: band.count }}
                  title={
                    band.char === '·'
                      ? t.end
                      : band.char === '…'
                        ? t.tail
                        : band.char
                  }
                >
                  <span>{band.char}</span>
                  <i style={{ background: person.color }} />
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      {!compact && <p>{t.detail}</p>}
    </section>
  );
}
