// Promises to your backers, played when the setting `promises` is 1.
// Four lie face up. A player may take one when setting sail, and settles it on coming home.
// size: 1 modest, 2 solid, 3 bold (see promisePay in settings.js). art is a picture in img/cards, some borrowed from a card; focus is the part to show when it is cropped.
export const PROMISES = [
  { id: 'booth', who: 'Felix Booth', job: 'gin maker', map: 'passage', at: ['ade'], size: 1, text: 'Reach Cape Adelaide (space 5).', art: 'booths-gin', history: 'He paid for John Ross’s 1829 voyage when the Admiralty wouldn’t. It found the North Magnetic Pole, and Ross named Boothia after him.' },
  { id: 'franklin', who: 'Lady Franklin', job: 'searching for her husband', map: 'passage', at: ['bes'], size: 1, text: 'Reach the place where Erebus and Terror were trapped (space 5).', art: 'lady-franklin', focus: '50% 30%', credit: 'From a drawing by Amélie Romilly, 1816. National Portrait Gallery, London.', history: 'She bought the yacht Fox in 1857 to search for her husband. It brought back the only written message found from his expedition.' },
  { id: 'hbc', who: 'Hudson’s Bay Company', job: 'fur traders', map: 'passage', at: ['qmg', 'cam'], size: 2, text: 'Reach Queen Maud Gulf or Cambridge Bay (space 7).', art: 'hudsons-bay-company', focus: '28% 50%', history: 'It sent Dease and Simpson to fill the gaps in the map of this coast. Three summers cost it £1,000.' },
  { id: 'jesup', who: 'Morris Jesup', job: 'president of the Peary Arctic Club', map: 'north', at: ['mj'], size: 1, text: 'Reach Cape Morris Jesup (space 4).', art: 'morris-jesup', focus: '88% 0%', credit: 'From a photograph by Alman & Co., 1904. Library of Congress.', history: 'He helped to pay for Peary’s expeditions. Peary reached this cape in 1900, and it carries Jesup’s name.' },
  { id: 'storting', who: 'The Norwegian parliament', job: 'backers of the Fram', map: 'north', at: ['fr7'], size: 2, text: 'Reach the place where Nansen leaves the Fram (space 7).', art: 'norwegian-parliament', focus: '30% 50%', history: 'It granted Nansen 280,000 kroner to test his idea that the ice would carry a ship across the Arctic.' },
  { id: 'ziegler', who: 'William Ziegler', job: 'baking powder millionaire', map: 'north', far: 10, size: 3, text: 'Reach space 10 or further.', art: 'numbered-flags', history: 'He paid for expeditions in 1901 and 1903, wanting the American flag at the Pole.' },
  { id: 'beardmore', who: 'William Beardmore', job: 'shipbuilder', map: 'south', at: ['bea'], size: 3, text: 'Reach the Beardmore Glacier (space 9).', art: 'william-beardmore', focus: '43% 0%', credit: 'From a portrait published in 1901, via Grace’s Guide.', history: 'He guaranteed a £7,000 loan for Shackleton, who named the glacier after him.' },
  { id: 'heiberg', who: 'Axel Heiberg', job: 'brewery founder', map: 'south', at: ['hei'], size: 3, text: 'Reach the Axel Heiberg Glacier (space 10).', art: 'axel-heiberg', focus: '50% 0%', credit: 'From a photograph by Ludvig Forbech, about 1910–1920. Oslo Museum.', history: 'He backed Nansen and helped to pay for the Fram. The glacier Amundsen climbed carries his name.' },
  { id: 'gaumont', who: 'Gaumont', job: 'film company', photo: 2, size: 3, text: 'Take 2 photographs on this voyage.', art: 'cinematograph', history: 'It signed a film rights agreement with Scott in November 1910.' },
  { id: 'royal', who: 'The Royal Society and the Royal Geographical Society', job: '', sci: 2, size: 2, text: 'Play 2 science cards on this voyage.', art: 'royal-societies', focus: '30% 50%', history: 'They organised Scott’s Discovery expedition, which had scientific orders as well as geographical ones.' },
  { id: 'biscuits', who: 'Huntley & Palmers', job: 'biscuit makers', far: 5, left: 3, size: 1, text: 'Reach space 5 or further, and come home with at least 3 supplies.', art: 'huntley-and-palmers', focus: '46% 50%', history: 'They baked a special biscuit for Scott’s last expedition. Tins of it were still in his hut in 1999.' },
  { id: 'bennett', who: 'James Gordon Bennett', job: 'owner of the New York Herald', record: true, late: true, size: 2, text: 'Go further than any player had gone on that map when you sailed.', art: 'gordon-bennett', focus: '55% 0%', credit: 'From a Bain News Service picture. Library of Congress.', history: 'He paid for the Jeannette’s 1879 attempt on the Pole, knowing it would sell newspapers.' },
];
export const promise = Object.fromEntries(PROMISES.map((q) => [q.id, q]));
export const SIZES = ['', 'Modest', 'Solid', 'Bold'];
/** What a voyage must remember for its promise. rec: the furthest anyone had gone on this map. */
export const freshTrack = (rec) => ({ seen: [], photos: 0, science: 0, rec });
/** Has this voyage done what was promised? t: { far, track }. */
export function isKept(q, t, supplies) {
  const k = t.track;
  return !((q.at && !q.at.some((x) => k.seen.includes(x))) || (q.far && t.far < q.far) || (q.photo && k.photos < q.photo) || (q.sci && k.science < q.sci) || (q.left && supplies < q.left) || (q.record && t.far <= k.rec));
}
/** How far along it is, in a few words. */
export function progress(q, t, supplies) {
  const k = t.track;
  if (q.photo) return `${Math.min(k.photos, q.photo)} of ${q.photo} photographs taken`;
  if (q.sci) return `${Math.min(k.science, q.sci)} of ${q.sci} science cards played`;
  if (q.left) return `space ${t.far} of ${q.far}, and ${supplies} of ${q.left} supplies`;
  if (q.record) return `your furthest is space ${t.far}, and you must reach ${k.rec + 1}`;
  if (q.far) return `space ${t.far} of ${q.far}`;
  return 'not there yet';
}
