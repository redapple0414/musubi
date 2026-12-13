const KEY = 'musubi-last-meeting-place';

/** A new gift starts with the last place typed here, after any saved draft is restored. */
export function lastMeetingPlace(): string {
  try {
    return (localStorage.getItem(KEY) || '').slice(0, 150);
  } catch {
    return '';
  }
}

export function rememberMeetingPlace(place: string): void {
  try {
    localStorage.setItem(KEY, place.slice(0, 150));
  } catch {
    // A blocked browser store must not prevent editing or creating a gift.
  }
}
