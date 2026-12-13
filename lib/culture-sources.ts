import type { Country } from './gifts';
export const cultureSources: Record<Country, { label: string; url: string }[]> =
  {
    japan: [
      {
        label:
          'Japan Kanji Aptitude Testing Foundation — Kanji message contest',
        url: 'https://www.kanken.or.jp/kanji-contest/',
      },
      {
        label: 'Japan Kanji Aptitude Testing Foundation — Kanji of the Year',
        url: 'https://www.kanken.or.jp/kotoshinokanji/',
      },
      {
        label: 'Agency for Cultural Affairs — Shodō and its history',
        url: 'https://www.bunka.go.jp/prmagazine/rensai/news/news_004.html',
      },
      {
        label: 'Agency for Cultural Affairs — Shodō',
        url: 'https://online.bunka.go.jp/heritages/detail/578312',
      },
      {
        label: 'Nagoya City Museum — Seal carver Yo Ennen',
        url: 'https://www.museum.city.nagoya.jp/collection/data/data_54/index.html',
      },
    ],
    scotland: [
      {
        label: 'National Museums Scotland — Tartan',
        url: 'https://www.nms.ac.uk/discover-catalogue/tartan',
      },
      {
        label: 'National Library of Scotland — Scottish traditional culture',
        url: 'https://www.nls.uk/tools-for-research/family-history/scottish-traditional-culture/',
      },
      {
        label: 'Scottish Register of Tartans — Frequently asked questions',
        url: 'https://www.tartanregister.gov.uk/FAQ',
      },
      {
        label: 'Scottish Register of Tartans — Registration guidance',
        url: 'https://www.tartanregister.gov.uk/registerGuidance',
      },
      {
        label: 'Standing Council of Scottish Chiefs · Clans & families',
        url: 'https://www.clanchiefs.org.uk/chief/',
      },
    ],
    india: [
      {
        label: 'QAGOMA — Kaavad makers of Bassi',
        url: 'https://collection.qagoma.qld.gov.au/page/kaavad-makers',
      },
      {
        label: 'Sanskriti Museums — A Mendicant’s Portable Shrine',
        url: 'https://artsandculture.google.com/asset/a-mendicant%E2%80%99s-portable-shrine/MQG9I6--Po2NUg?hl=en',
      },
      {
        label: 'IGNCA — Sansad ki Kala, Shilp Deergha',
        url: 'https://sansadkikala.ignca.gov.in/details/shilp-deergha/en',
      },
    ],
    mexico: [
      {
        label: 'Secretaría de Cultura — Homage to Pedro Linares',
        url: 'https://www.gob.mx/cultura/prensa/el-museo-nacional-de-culturas-populares-rinde-homenaje-a-pedro-linares-creador-de-los-alebrijes-por-su-119-aniversario?idiom=es-MX',
      },
      {
        label: 'Secretaría de Cultura — Gabriel Sosa and Tilcajete woodcarving',
        url: 'https://www.gob.mx/cultura/prensa/gabriel-sosa-artesano-creador-de-alebrijes-de-madera-al-estilo-tilcajete-oaxaca?idiom=es-MX',
      },
      {
        label: 'CONABIO — Fauna mexicana y arte popular',
        url: 'https://www.gob.mx/conabio/prensa/fauna-mexicana-y-arte-popular',
      },
    ],
    trinidad: [
      {
        label: 'Office of the President — Calypso History Month address',
        url: 'https://otp.tt/excerpts-from-an-address-at-the-annual-calypso-history-month-gala-2018/',
      },
      {
        label: 'NALIS — Carnival',
        url: 'https://www.nalis.gov.tt/resources/tt-content-guide/carnival/',
      },
      {
        label: 'NALIS — Calypso and soca',
        url: 'https://www.nalis.gov.tt/resources/tt-content-guide/calypso/',
      },
      {
        label: 'NALIS — Steelband',
        url: 'https://www.nalis.gov.tt/resources/tt-content-guide/steelband/',
      },
      {
        label: 'United Nations — World Steelpan Day',
        url: 'https://www.un.org/en/observances/steelpan-day',
      },
    ],
  };
