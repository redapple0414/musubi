import type { Locale } from './i18n';
const en = {
  choose: 'Choose a clan',
  search: 'Search clans or families',
  none: 'My own story',
  other: 'Another clan or family',
  empty: 'No matching name. You can add your own connection.',
  palette: 'Clan reference colours',
  original: 'Contemporary musubi palette',
  reference:
    'Colours inspired by the linked tartan record. This is a new pattern, not a reproduction.',
  personal:
    'Your favourite things add accent threads. Your names shape their spacing.',
  custom:
    'This name shapes an original stripe rhythm. We have not verified a historic tartan palette for it.',
  preview: 'Weave preview',
  browse: 'Browse all clans',
  clear: 'Without a clan',
  close: 'Done',
  learn: 'Discover clans & tartan',
};
export const clanUI: Record<Locale, typeof en> = {
  en,
  ja: {
    choose: 'クランを選ぶ',
    search: 'クラン・家族名を検索',
    none: '自分たちの物語から',
    other: 'ほかのクラン・家族',
    empty: '一致する名前がありません。知っているつながりを入力できます。',
    palette: '参考にしたクランの色',
    original: 'musubiオリジナルの配色',
    reference:
      'リンク先のタータンの色を参考にしています。歴史的な柄の複製ではなく、新しい柄です。',
    personal: '二人の好きなものが差し色に、名前が縞の間隔に反映されます。',
    custom:
      'この名前からオリジナルの縞のリズムを作ります。歴史的なタータンの配色は確認できていません。',
    preview: '織り柄のプレビュー',
    browse: 'クラン一覧から選ぶ',
    clear: 'クランを指定しない',
    close: '完了',
    learn: 'クランとタータンを知る',
  },
  es: {
    choose: 'Elegir un clan',
    search: 'Buscar clanes o familias',
    none: 'Nuestra propia historia',
    other: 'Otro clan o familia',
    empty: 'No hay coincidencias. Puedes añadir tu conexión.',
    palette: 'Colores de referencia del clan',
    original: 'Paleta original de musubi',
    reference:
      'Colores inspirados en el tartán enlazado. Es un patrón nuevo, no una reproducción.',
    personal:
      'Vuestros gustos aportan hilos de acento; los nombres definen su separación.',
    custom:
      'Este nombre crea un ritmo original de rayas. No hemos verificado una paleta histórica para él.',
    preview: 'Vista previa del tejido',
    browse: 'Explorar todos los clanes',
    clear: 'Sin clan',
    close: 'Listo',
    learn: 'Descubre los clanes y el tartán',
  },
  pt: {
    choose: 'Escolher um clã',
    search: 'Buscar clãs ou famílias',
    none: 'Nossa própria história',
    other: 'Outro clã ou família',
    empty: 'Nenhum nome encontrado. Você pode adicionar sua conexão.',
    palette: 'Cores de referência do clã',
    original: 'Paleta original da musubi',
    reference:
      'Cores inspiradas no tartã indicado. É um padrão novo, não uma reprodução.',
    personal:
      'Os gostos de vocês trazem fios de destaque; os nomes definem o espaçamento.',
    custom:
      'Este nome cria um ritmo original de listras. Não verificamos uma paleta histórica para ele.',
    preview: 'Prévia da trama',
    browse: 'Explorar todos os clãs',
    clear: 'Sem clã',
    close: 'Pronto',
    learn: 'Conheça os clãs e o tartã',
  },
  hi: {
    choose: 'कबीला चुनें',
    search: 'कबीला या परिवार खोजें',
    none: 'हमारी अपनी कहानी',
    other: 'दूसरा कबीला या परिवार',
    empty: 'नाम नहीं मिला। अपना जुड़ाव जोड़ सकते हैं।',
    palette: 'कबीले के संदर्भ रंग',
    original: 'musubi के मौलिक रंग',
    reference: 'रंग जुड़े हुए टार्टन रिकॉर्ड से प्रेरित हैं। यह नया पैटर्न है, उसकी नकल नहीं।',
    personal: 'आपकी पसंद से विशेष रंगों के धागे जुड़ते हैं; नाम उनकी दूरी तय करते हैं।',
    custom:
      'यह नाम धारियों की नई लय बनाता है। इसके लिए ऐतिहासिक टार्टन के रंग सत्यापित नहीं हैं।',
    preview: 'बुनाई की झलक',
    browse: 'सभी कबीले देखें',
    clear: 'बिना कबीले के',
    close: 'हो गया',
    learn: 'कबीलों और टार्टन को जानें',
  },
};
