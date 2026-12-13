import { sett, type Input } from './gifts';
import { findClan } from './scotland';
import type { Locale } from './i18n';

function short(value: string, limit: number) {
  const chars = Array.from(value.trim());
  return chars.length > limit
    ? chars.slice(0, limit - 1).join('') + '…'
    : chars.join('');
}
/** Describe the actual bands, so a planner cannot invent a giver or palette provenance. */
export function tartanAdaptation(input: Input): string {
  const bands = sett(input);
  const uses = (source: string) =>
    bands.some((band) => 'source' in band && band.source === source);
  const name = short(input.name, 45),
    giver = short(input.giver, 35),
    likes = short(input.likes, 40);
  const hasGiver = !!giver && uses('giver'),
    hasPlace = uses('place');
  const chosen = input.scottishConnection?.clan?.trim();
  const clan = chosen ? findClan(chosen) : undefined;
  const clanName = short(clan?.name || chosen || '', 45);
  const connectionColors = new Set(
    bands
      .filter((band) => 'source' in band && band.source === 'connection')
      .map((band) => band.color.toLowerCase()),
  );
  const sourced =
    !!clan?.palette?.length &&
    clan.palette.every((color) => connectionColors.has(color.toLowerCase()));
  const hasConnection = !!chosen && uses('connection');
  const surname = short(input.scottishConnection?.surname || '', 40),
    region = short(input.scottishConnection?.region || '', 45);
  const localConnection =
    !chosen && uses('connection') && (surname || region)
      ? [surname, region].filter(Boolean).join(' · ')
      : '';

  const copy: Record<Locale, string[]> = {
    en: [
      hasGiver
        ? `${name} and ${giver} shape the broad stripe rhythm with their names.`
        : `${name}’s name shapes the broad stripe rhythm.`,
      likes
        ? `The entered interests (${likes}) guide the personal colours.`
        : 'A personal palette supplies the colours.',
      hasPlace ? 'The meeting place shapes fine separator rhythms.' : '',
      hasConnection
        ? sourced
          ? `Fine ${clanName} accents use approximate reference colours from the Scottish Register of Tartans.`
          : `${clanName} shapes fine accents in a contemporary palette; this app has no sourced palette for this connection.`
        : '',
      localConnection
        ? `The entered connection (${localConnection}) shapes fine accents in the personal palette, without claiming ancestry or a historic regional pattern.`
        : '',
      'This is a new, unregistered personal sett.',
    ],
    ja: [
      hasGiver
        ? `${name}と${giver}の名前を、太い縞のリズムにしています。`
        : `${name}の名前を、太い縞のリズムにしています。`,
      likes
        ? `入力した好み（${likes}）をもとに個人の配色を選んでいます。`
        : '個人向けの配色を使っています。',
      hasPlace ? '出会った場所は細い区切り線のリズムに反映しています。' : '',
      hasConnection
        ? sourced
          ? `${clanName}の細い差し色には、スコットランドの公式登録簿を参考にした近似色を使っています。`
          : `${clanName}の名を細い線に反映し、新たに選んだ配色を使っています。このアプリには同じつながりの色の資料がありません。`
        : '',
      localConnection
        ? `入力したつながり（${localConnection}）を、個人の配色による細い線に反映しています。家系や歴史的な地域の柄を示すものではありません。`
        : '',
      '新しく作った未登録の柄です。',
    ],
    es: [
      hasGiver
        ? `Los nombres de ${name} y ${giver} forman el ritmo de las franjas anchas.`
        : `El nombre de ${name} forma el ritmo de las franjas anchas.`,
      likes
        ? `Los gustos indicados (${likes}) guían los colores personales.`
        : 'Se utiliza una paleta personal.',
      hasPlace
        ? 'El lugar del encuentro da ritmo a las líneas finas de separación.'
        : '',
      hasConnection
        ? sourced
          ? `Los detalles de ${clanName} usan colores aproximados de referencia del Registro Escocés de Tartanes.`
          : `${clanName} forma detalles finos con una paleta contemporánea; la app no tiene una paleta documentada para esta conexión.`
        : '',
      localConnection
        ? `La conexión indicada (${localConnection}) da forma a detalles finos con colores personales, sin afirmar ascendencia ni reproducir un patrón regional histórico.`
        : '',
      'Es un diseño personal nuevo, sin registrar.',
    ],
    pt: [
      hasGiver
        ? `Os nomes de ${name} e ${giver} formam o ritmo das faixas largas.`
        : `O nome de ${name} forma o ritmo das faixas largas.`,
      likes
        ? `Os gostos informados (${likes}) orientam as cores pessoais.`
        : 'É utilizada uma paleta pessoal.',
      hasPlace
        ? 'O lugar do encontro define o ritmo das linhas finas de separação.'
        : '',
      hasConnection
        ? sourced
          ? `Os detalhes de ${clanName} usam cores aproximadas de referência do Registro Escocês de Tartans.`
          : `${clanName} forma detalhes finos com uma paleta contemporânea; o app não tem uma paleta documentada para esta conexão.`
        : '',
      localConnection
        ? `A conexão informada (${localConnection}) define detalhes finos com cores pessoais, sem afirmar ancestralidade nem reproduzir um padrão regional histórico.`
        : '',
      'É um padrão pessoal novo, sem registro.',
    ],
    hi: [
      hasGiver
        ? `${name} और ${giver} के नाम चौड़ी धारियों की लय बनाते हैं।`
        : `${name} का नाम चौड़ी धारियों की लय बनाता है।`,
      likes
        ? `दी गई पसंद (${likes}) व्यक्तिगत रंग चुनने में इस्तेमाल होती है।`
        : 'व्यक्तिगत रंगों का प्रयोग किया गया है।',
      hasPlace ? 'मिलने की जगह महीन अलग करने वाली रेखाओं की लय बनाती है।' : '',
      hasConnection
        ? sourced
          ? `${clanName} की महीन रेखाओं में स्कॉटिश टार्टन रजिस्टर के संदर्भ रंगों के अनुमानित रूप हैं।`
          : `${clanName} का नाम महीन रेखाएँ बनाता है और नए रंग लिए गए हैं; इस ऐप में इस संबंध की प्रलेखित रंग-सूची नहीं है।`
        : '',
      localConnection
        ? `दिया गया संबंध (${localConnection}) व्यक्तिगत रंगों में महीन रेखाएँ बनाता है; यह वंश या ऐतिहासिक क्षेत्रीय पैटर्न का दावा नहीं है।`
        : '',
      'यह नया, अपंजीकृत व्यक्तिगत पैटर्न है।',
    ],
  };
  return copy[input.language || 'en'].filter(Boolean).join(' ');
}
