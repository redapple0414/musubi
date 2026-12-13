import type { Input } from './gifts';
import { resolveGiftType, usesGiftPhoto, type GiftType } from './gift-types';

/** The creation form and its creative payload use the same optional fields. */
export function giftInputFields(kind: GiftType) {
  return {
    likes: kind !== 'daruma',
    wish: kind === 'daruma',
    place: [
      'kanji',
      'ukiyoe',
      'tartan',
      'kaavad',
      'bollywood',
      'lucha',
      'calypso',
      'robber',
      'loteria',
    ].includes(kind),
    pronunciation: false,
    photo: usesGiftPhoto(kind),
    scotland: kind === 'tartan',
  };
}

/** Generation only: keep the original draft, contact and profile seed untouched. */
export function giftCreationInput(input: Input): Input {
  const fields = giftInputFields(
    resolveGiftType(input.country, input.giftType),
  );
  return {
    ...input,
    likes: fields.likes ? input.likes : '',
    wish: fields.wish ? input.wish : '',
    meetingPlace: fields.place ? input.meetingPlace : '',
    pronunciation: '',
  };
}
