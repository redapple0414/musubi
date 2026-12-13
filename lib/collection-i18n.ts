import type { Locale } from './i18n';
const en = {
  encounters: 'People I’ve met',
  received: 'Received gifts',
  sent: 'Gifts I’ve created',
  mapTitle: 'A world of encounters',
  mapNote:
    'Explore by their country. Pins show countries, not the exact place you met.',
  all: 'All countries',
  unknown: 'Country not located',
  countries: 'Countries & regions',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  reset: 'Reset map',
  receivedNote:
    'Your own keepsakes, saved from the gifts you receive. Open a gift link to add one here.',
  saveReceived: 'Keep in received gifts',
  savedReceived: 'Saved to your collection',
  openCollection: 'Open received gifts',
  keepNote:
    'Saves a private copy that stays even if the original gift link is disabled.',
  usePhoto: 'Reflect this photo in the gift',
  photoNote:
    'With this option on, your photo is sent to OpenAI to personalize the gift. The original is saved privately with this encounter and is not included on the gift link. Take photos with their permission.',
  photoPrivate:
    'This photo is saved privately with the encounter. It is only sent to OpenAI when you create a gift with photo reflection enabled.',
  retryArt: 'Try the artwork again',
  artPending:
    'Your name and story are ready. The artwork could not finish. Retry just the artwork without starting over.',
  mapSelect: 'Select a country to see the people you’ve met.',
  noMatches: 'No encounters match this search.',
};
export type CollectionMessages = typeof en;
export const collectionMessages: Record<Locale, CollectionMessages> = {
  en,
  ja: {
    encounters: '出会った人',
    received: 'もらった贈り物',
    sent: '作った贈り物',
    mapTitle: '世界に広がる、出会い',
    mapNote:
      '相手の国ごとに表示します。ピンは実際に出会った場所ではなく、国の位置です。',
    all: 'すべての国',
    unknown: '国の位置が未設定',
    countries: '国・地域',
    zoomIn: '拡大',
    zoomOut: '縮小',
    reset: '地図を戻す',
    receivedNote:
      '受け取った贈り物を、あなたのコレクションに。贈り物のリンクを開いて保存できます。',
    saveReceived: 'もらった贈り物に保存',
    savedReceived: 'コレクションに保存しました',
    openCollection: 'もらった贈り物を開く',
    keepNote:
      '自分だけのコピーを保存します。元のリンクが無効になっても残ります。',
    usePhoto: 'この写真を贈り物に反映する',
    photoNote:
      'オンにすると、写真をOpenAIに送って贈り物に反映します。元の写真は出会いの記録に非公開で保存し、贈り物のリンクには含めません。撮影は相手の了承を得て行ってください。',
    photoPrivate:
      '写真は出会いの記録に非公開で保存します。写真の反映をオンにして贈り物を作るときだけ、OpenAIに送ります。',
    retryArt: 'アートだけ再作成',
    artPending:
      '名前と物語は完成しました。アートの作成が完了しなかったため、アートだけ再試行できます。',
    mapSelect: '国を選ぶと、出会った人の記録が開きます。',
    noMatches: '条件に一致する出会いがありません。',
  },
  es: {
    encounters: 'Personas que conocí',
    received: 'Regalos recibidos',
    sent: 'Regalos que creé',
    mapTitle: 'Un mundo de encuentros',
    mapNote:
      'Explora por su país. Los pines indican países, no el lugar exacto del encuentro.',
    all: 'Todos los países',
    unknown: 'País sin localizar',
    countries: 'Países y regiones',
    zoomIn: 'Acercar',
    zoomOut: 'Alejar',
    reset: 'Restablecer mapa',
    receivedNote:
      'Recuerdos propios de los regalos que recibes. Abre un enlace de regalo para guardarlo aquí.',
    saveReceived: 'Guardar en regalos recibidos',
    savedReceived: 'Guardado en tu colección',
    openCollection: 'Abrir regalos recibidos',
    keepNote:
      'Guarda una copia privada que permanece aunque se desactive el enlace original.',
    usePhoto: 'Reflejar esta foto en el regalo',
    photoNote:
      'Al activar esta opción, la foto se envía a OpenAI para personalizar el regalo. El original se guarda de forma privada con el encuentro y no aparece en el enlace. Pide permiso antes de fotografiar.',
    photoPrivate:
      'La foto se guarda de forma privada con el encuentro. Solo se envía a OpenAI al crear un regalo con la opción de reflejar la foto activada.',
    retryArt: 'Reintentar solo el arte',
    artPending:
      'El nombre y la historia están listos. El arte no terminó; puedes reintentarlo sin empezar de nuevo.',
    mapSelect: 'Elige un país para ver a las personas que conociste.',
    noMatches: 'Ningún encuentro coincide con la búsqueda.',
  },
  pt: {
    encounters: 'Pessoas que conheci',
    received: 'Presentes recebidos',
    sent: 'Presentes que criei',
    mapTitle: 'Um mundo de encontros',
    mapNote:
      'Explore pelo país da pessoa. Os pontos indicam países, não o local exato do encontro.',
    all: 'Todos os países',
    unknown: 'País não localizado',
    countries: 'Países e regiões',
    zoomIn: 'Ampliar',
    zoomOut: 'Reduzir',
    reset: 'Redefinir mapa',
    receivedNote:
      'Suas lembranças dos presentes recebidos. Abra um link de presente para salvá-lo aqui.',
    saveReceived: 'Salvar nos presentes recebidos',
    savedReceived: 'Salvo na sua coleção',
    openCollection: 'Abrir presentes recebidos',
    keepNote:
      'Salva uma cópia privada que permanece mesmo se o link original for desativado.',
    usePhoto: 'Refletir esta foto no presente',
    photoNote:
      'Com esta opção ativa, a foto é enviada à OpenAI para personalizar o presente. O original fica privado no encontro e não aparece no link. Peça permissão antes de fotografar.',
    photoPrivate:
      'A foto fica privada no encontro. Só é enviada à OpenAI ao criar um presente com a opção de refletir a foto ativada.',
    retryArt: 'Tentar a arte novamente',
    artPending:
      'O nome e a história estão prontos. A arte não terminou; tente novamente sem recomeçar.',
    mapSelect: 'Escolha um país para ver as pessoas que conheceu.',
    noMatches: 'Nenhum encontro corresponde à busca.',
  },
  hi: {
    encounters: 'जिनसे मैं मिला',
    received: 'मिले हुए उपहार',
    sent: 'मेरे बनाए उपहार',
    mapTitle: 'मुलाकातों की दुनिया',
    mapNote: 'लोगों के देश के अनुसार देखें। पिन देश दिखाते हैं, मुलाकात की सटीक जगह नहीं।',
    all: 'सभी देश',
    unknown: 'देश का स्थान नहीं मिला',
    countries: 'देश और क्षेत्र',
    zoomIn: 'बड़ा करें',
    zoomOut: 'छोटा करें',
    reset: 'मानचित्र रीसेट करें',
    receivedNote: 'मिले हुए उपहारों की अपनी यादें। उपहार का लिंक खोलकर यहाँ सहेजें।',
    saveReceived: 'मिले हुए उपहारों में सहेजें',
    savedReceived: 'आपके संग्रह में सहेजा गया',
    openCollection: 'मिले हुए उपहार खोलें',
    keepNote: 'निजी प्रति सहेजता है जो मूल लिंक बंद होने पर भी रहती है।',
    usePhoto: 'इस फोटो को उपहार में शामिल करें',
    photoNote:
      'यह विकल्प चालू होने पर फोटो उपहार बनाने के लिए OpenAI को भेजी जाती है। मूल फोटो मुलाकात के साथ निजी रहती है और उपहार के लिंक में नहीं आती। फोटो लेने से पहले अनुमति लें।',
    photoPrivate:
      'फोटो मुलाकात के साथ निजी रहती है। फोटो वाला विकल्प चालू करके उपहार बनाते समय ही यह OpenAI को भेजी जाती है।',
    retryArt: 'केवल कला फिर बनाएँ',
    artPending:
      'नाम और कहानी तैयार हैं। कला पूरी नहीं हुई। शुरुआत से किए बिना केवल कला फिर बनाएँ।',
    mapSelect: 'लोगों को देखने के लिए देश चुनें।',
    noMatches: 'इस खोज से कोई मुलाकात नहीं मिली।',
  },
};
