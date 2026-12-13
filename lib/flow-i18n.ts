import type { Locale } from './i18n';
import type { Country, Input } from './gifts';

type FlowMessages = {
  sample: string;
  choose: string;
  sampleNote: string;
  more: string;
  details: string;
  give: string;
  options: string;
  from: string;
  musicSample: string;
  musicNote: string;
  lyrics: string;
  connection: string;
  summary: string;
  promises: Record<Country, string>;
  examples: Record<Country, string>;
};
export const flowMessages: Record<Locale, FlowMessages> = {
  en: {
    sample: 'View sample',
    choose: 'Create this gift',
    sampleNote:
      'An illustrative sample. Your gift will be made from your own story.',
    more: 'Add a photo or more details',
    details: 'About this gift',
    give: 'Give this gift',
    options: 'Save & gift details',
    from: 'From',
    musicSample: 'Try the name melody',
    musicNote:
      'This preview plays synthesized Steelpan-style notes only. The full gift adds original sung lyrics and a Soca-inspired rhythm; a vocal sample is not available yet.',
    lyrics: 'Original sample lyrics · English',
    connection:
      'Gift generation is not connected yet. You can explore samples, or connect the generation services in Settings.',
    summary:
      'A gift for {name}, inspired by “{likes}” and {giver}’s love of “{giverLikes}”.',
    promises: {
      japan: 'Your name, in brushstrokes.',
      scotland: 'Your story, woven in colour.',
      india: 'Your meeting, a story to unfold.',
      mexico: 'Your loves, one extraordinary creature.',
      trinidad: 'Your name, in a song.',
    },
    examples: {
      japan: 'Akari · light & jasmine',
      scotland: 'Alex × Maya · ocean blue & sunflower gold',
      india: 'Alex × Maya · a meeting, tea, a gift',
      mexico: 'Alex · cats, dragons & the sea',
      trinidad: 'Sunshine Alex · a name, a chorus, a dedication',
    },
  },
  ja: {
    sample: 'サンプルを見る',
    choose: 'この贈り物を作る',
    sampleNote:
      '架空の人物をもとにした作品例です。実際の贈り物には、あなたたちの物語が反映されます。',
    more: '写真や、もっと詳しい情報を追加',
    details: 'この贈り物について',
    give: 'この贈り物を渡す',
    options: '保存・作品の詳細',
    from: '贈る人',
    musicSample: '名前のメロディを試す',
    musicNote:
      '試聴できるのはSteelpan風の合成音による名前の音のみです。実際の贈り物にはオリジナルの歌詞・歌声とSoca風のリズムが加わります。歌入りの試聴サンプルは準備中です。',
    lyrics: 'オリジナル歌詞の例・英語',
    connection:
      '贈り物の生成サービスはまだ接続されていません。サンプルを試すか、設定から生成サービスを接続できます。',
    summary:
      '{name}の「{likes}」と、{giver}の「{giverLikes}」への想いを込めた贈り物。',
    promises: {
      japan: 'あなたの名前を、書に。',
      scotland: 'あなたらしさを、織り模様に。',
      india: '二人の出会いを、開く物語に。',
      mexico: '好きなものから、一体の幻獣を。',
      trinidad: 'あなたの名前を、歌う一曲に。',
    },
    examples: {
      japan: 'Akari · 明るさとジャスミン',
      scotland: 'Alex × Maya · 海の青とひまわりの金色',
      india: 'Alex × Maya · 出会い、お茶、贈り物',
      mexico: 'Alex · 猫とドラゴンと海',
      trinidad: 'Sunshine Alex · 名前、サビ、贈る言葉',
    },
  },
  es: {
    sample: 'Ver ejemplo',
    choose: 'Crear este regalo',
    sampleNote:
      'Un ejemplo ilustrativo. Tu regalo se creará a partir de vuestra historia.',
    more: 'Añadir una foto o más detalles',
    details: 'Sobre este regalo',
    give: 'Entregar este regalo',
    options: 'Guardar y ver detalles',
    from: 'De',
    musicSample: 'Prueba la melodía del nombre',
    musicNote:
      'Esta muestra reproduce solo notas sintetizadas inspiradas en el steelpan. El regalo completo añade letras originales cantadas y ritmo inspirado en soca; la muestra vocal aún no está disponible.',
    lyrics: 'Letra original de ejemplo · Inglés',
    connection:
      'La generación de regalos aún no está conectada. Explora los ejemplos o conecta los servicios en Ajustes.',
    summary:
      'Un regalo para {name}, inspirado en «{likes}» y en el amor de {giver} por «{giverLikes}».',
    promises: {
      japan: 'Tu nombre, en pinceladas.',
      scotland: 'Tu historia, tejida en color.',
      india: 'Vuestro encuentro, una historia que se abre.',
      mexico: 'Lo que amas, una criatura extraordinaria.',
      trinidad: 'Tu nombre, en una canción.',
    },
    examples: {
      japan: 'Akari · luz y jazmín',
      scotland: 'Alex × Maya · azul del mar y oro del girasol',
      india: 'Alex × Maya · un encuentro, té, un regalo',
      mexico: 'Alex · gatos, dragones y mar',
      trinidad: 'Sunshine Alex · nombre, estribillo y dedicatoria',
    },
  },
  pt: {
    sample: 'Ver exemplo',
    choose: 'Criar este presente',
    sampleNote:
      'Um exemplo ilustrativo. Seu presente será criado a partir da história de vocês.',
    more: 'Adicionar foto ou mais detalhes',
    details: 'Sobre este presente',
    give: 'Entregar este presente',
    options: 'Salvar e ver detalhes',
    from: 'De',
    musicSample: 'Experimente a melodia do nome',
    musicNote:
      'Esta prévia toca apenas notas sintetizadas inspiradas no steelpan. O presente completo inclui letra original cantada e ritmo inspirado em soca; a amostra vocal ainda não está disponível.',
    lyrics: 'Letra original de exemplo · Inglês',
    connection:
      'A geração de presentes ainda não está conectada. Explore os exemplos ou conecte os serviços nas Configurações.',
    summary:
      'Um presente para {name}, inspirado em “{likes}” e no amor de {giver} por “{giverLikes}”.',
    promises: {
      japan: 'Seu nome, em pinceladas.',
      scotland: 'Sua história, tecida em cores.',
      india: 'Seu encontro, uma história para abrir.',
      mexico: 'Suas paixões, uma criatura extraordinária.',
      trinidad: 'Seu nome, em uma canção.',
    },
    examples: {
      japan: 'Akari · luz e jasmim',
      scotland: 'Alex × Maya · azul do mar e dourado do girassol',
      india: 'Alex × Maya · encontro, chá, presente',
      mexico: 'Alex · gatos, dragões e mar',
      trinidad: 'Sunshine Alex · nome, refrão e dedicatória',
    },
  },
  hi: {
    sample: 'नमूना देखें',
    choose: 'यह उपहार बनाएँ',
    sampleNote: 'यह एक काल्पनिक उदाहरण है। आपका उपहार आपकी अपनी कहानी से बनेगा।',
    more: 'फ़ोटो या और जानकारी जोड़ें',
    details: 'इस उपहार के बारे में',
    give: 'यह उपहार दें',
    options: 'सहेजें और विवरण देखें',
    from: 'देने वाले',
    musicSample: 'नाम की धुन आज़माएँ',
    musicNote:
      'इस नमूने में केवल Steelpan से प्रेरित कृत्रिम स्वर सुनाई देते हैं। पूरे उपहार में मौलिक गाए हुए बोल और Soca से प्रेरित ताल जुड़ते हैं। गायन वाला नमूना अभी उपलब्ध नहीं है।',
    lyrics: 'मौलिक बोलों का उदाहरण · अंग्रेज़ी',
    connection: 'उपहार बनाने की सेवाएँ अभी जुड़ी नहीं हैं। नमूने देखें या सेटिंग में सेवाएँ जोड़ें।',
    summary:
      '{name} के लिए उपहार, जिसमें “{likes}” और {giver} का “{giverLikes}” के लिए प्यार शामिल है।',
    promises: {
      japan: 'आपका नाम, कूची के रंग में।',
      scotland: 'आपकी कहानी, रंगों की बुनावट में।',
      india: 'आपकी मुलाक़ात, खुलती हुई कहानी।',
      mexico: 'आपकी पसंद से एक अनोखा जीव।',
      trinidad: 'आपका नाम, एक गीत में।',
    },
    examples: {
      japan: 'Akari · प्रकाश और चमेली',
      scotland: 'Alex × Maya · समंदर का नीला और सूरजमुखी का सुनहरा',
      india: 'Alex × Maya · मुलाक़ात, चाय, उपहार',
      mexico: 'Alex · बिल्लियाँ, ड्रैगन और समंदर',
      trinidad: 'Sunshine Alex · नाम, मुखड़ा और समर्पण',
    },
  },
};

export function giftSummary(input: Input, locale: Locale) {
  const brief = (value: string) => {
    const letters = Array.from(value.trim());
    return letters.length > 42
      ? letters.slice(0, 42).join('') + '…'
      : value.trim();
  };
  return flowMessages[locale].summary.replace(
    /\{(name|likes|giver|giverLikes)\}/g,
    (_, key: 'name' | 'likes' | 'giver' | 'giverLikes') => brief(input[key]),
  );
}
