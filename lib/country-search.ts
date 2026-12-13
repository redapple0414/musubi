// Keep kana voicing and non-Latin vowel marks while ignoring Latin accents.
export function normalizeCountrySearch(value: string) {
  return value
    .normalize('NFKC')
    .replace(/[\u30a1-\u30f6]/g, (kana) =>
      String.fromCharCode(kana.charCodeAt(0) - 0x60),
    )
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLocaleLowerCase()
    .replace(/[\s.()＆&\-_・\u2010-\u2015]/g, '');
}

// Readings are needed where the Japanese region name includes kanji. Kana-only
// names already match both scripts through normalizeCountrySearch.
const aliases: Record<string, string[]> = {
  AE: ['あらぶしゅちょうこくれんぽう', 'UAE'],
  AS: ['べいりょうさもあ'],
  AX: ['おーらんどしょとう'],
  BQ: ['おらんだりょうかりぶ'],
  BV: ['ぶーべとう'],
  CC: ['ここすきーりんぐしょとう'],
  CD: ['こんごみんしゅきょうわこく', 'きんしゃさ'],
  CF: ['ちゅうおうあふりかきょうわこく'],
  CG: ['こんごきょうわこく', 'ぶらざびる'],
  CK: ['くっくしょとう'],
  CN: ['ちゅうごく', 'チャイナ'],
  CX: ['くりすますとう'],
  DM: ['どみにかこく'],
  DO: ['どみにかきょうわこく'],
  EH: ['にしさはら'],
  FK: ['ふぉーくらんどしょとう'],
  FM: ['みくろねしあれんぽう'],
  FO: ['ふぇろーしょとう'],
  GB: ['UK', 'U.K.', 'イギリス', '英国', 'えいこく'],
  GF: ['ふつりょうぎあな'],
  GQ: ['せきどうぎにあ'],
  GS: ['さうすじょーじあさうすさんどうぃっちしょとう'],
  HK: ['香港', 'ほんこん'],
  HM: ['はーどとうまくどなるどしょとう'],
  IM: ['まんとう'],
  IO: ['えいりょういんどようちいき'],
  JP: ['日本国', 'にほん', 'にっぽん', 'にほんこく', 'ジャパン'],
  KP: ['きたちょうせん'],
  KR: ['かんこく', '大韓民国', 'だいかんみんこく'],
  KY: ['けいまんしょとう'],
  MH: ['まーしゃるしょとう'],
  MK: ['きたまけどにあ'],
  MO: ['マカオ', 'まかお'],
  MP: ['きたまりあなしょとう'],
  NF: ['のーふぉーくとう'],
  PF: ['ふつりょうぽりねしあ'],
  PM: ['さんぴえーるとうみくろんとう'],
  PN: ['ぴとけあんしょとう'],
  PS: ['ぱれすちなじちく'],
  SB: ['そろもんしょとう'],
  SJ: ['すばーるばるしょとうやんまいえんとう'],
  SS: ['みなみすーだん'],
  TC: ['たーくすかいこすしょとう'],
  TF: ['ふつりょうきょくなんしょとう'],
  TL: ['ひがしてぃもーる'],
  TT: ['T&T', 'Trinidad & Tobago', 'トリニダードトバゴ'],
  TW: ['たいわん'],
  UM: ['がっしゅうこくりょうゆうしょうりとう'],
  US: ['USA', 'U.S.A.', '米国', 'べいこく', 'あめりかがっしゅうこく'],
  VA: ['ばちかんしこく'],
  VC: ['せんとびんせんとおよびぐれなでぃーんしょとう'],
  VG: ['えいりょうゔぁーじんしょとう'],
  VI: ['べいりょうゔぁーじんしょとう'],
  ZA: ['みなみあふりか'],
};

export function countrySearchTerms(code: string, localizedNames: string[]) {
  return [
    ...new Set(
      [code, ...localizedNames, ...(aliases[code] || [])].map(
        normalizeCountrySearch,
      ),
    ),
  ];
}

export function matchesCountrySearch(terms: string[], query: string) {
  const normalized = normalizeCountrySearch(query);
  return terms.some((term) => term.includes(normalized));
}
