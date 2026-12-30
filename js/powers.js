// Starting powers for the explorers, played when the setting `powers` is 1.
// The numbers are read by js/game.js through power(p, key), and by the computer players in js/bot.js.
// These sizes came out level in test games between computer players (each explorer won 23% to 31%, where 25% is even).
export const POWERS = {
  Amundsen: { freeSpaces: 1 },          // the first space of each voyage costs no supplies
  Scott: { firstScience: 2 },           // extra fame for the first science card of each voyage
  Nansen: { hold: 2, supplies: 1 },     // the ship holds this many more, and extra supplies at the start
  Henson: { obstacles: 1 },             // this many obstacles each voyage cost no extra supplies
  Shackleton: { promiseTimes: 2, promiseNoMoney: 1 }, // promise fame, won or lost, is multiplied by this; promises pay no money
  Boyd: { firstPhoto: 2 },              // added to the number on the first photograph of each voyage
};
// Also understood: firstMarch, extra spaces on the first March of each voyage (worth nothing in tests: stopping to work wastes them).
/** The same powers in words. Change these with the numbers above. */
export const POWER_TEXT = {
  Amundsen: 'The first space of each voyage costs you no supplies.',
  Scott: 'Your first science card on each voyage gives 2 extra fame.',
  Nansen: 'Your ship holds 2 more supplies, and you start with 1 extra supply.',
  Henson: 'The first obstacle you cross on each voyage costs no extra supplies.',
  Shackleton: 'Promises to backers give double fame if kept and lose double if broken, but pay you no money.',
  Boyd: 'The first photograph you take on each voyage has 2 added to its number.',
};
/** For the powers that work once a voyage: is this player's still to come? Null for the others, or at home. */
export const powerReady = (p) => {
  const t = p.trip;
  if (!t || !p.power) return null;
  if (power(p, 'freeSpaces')) return !t.spaces;
  if (power(p, 'firstScience')) return !t.scienceDone;
  if (power(p, 'obstacles')) return (t.eased ?? 0) < power(p, 'obstacles');
  if (power(p, 'firstPhoto')) return !t.photoDone;
  return null;
};
export const power = (p, key) => p.power?.[key] ?? 0;
