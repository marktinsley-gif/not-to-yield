// Starting powers for the explorers, played when the setting `powers` is 1.
// The numbers are read by js/game.js through power(p, key), and by the computer players in js/bot.js.
export const POWERS = {
  Amundsen: { firstMarch: 1 },          // the first March of each voyage goes this many spaces further
  Scott: { firstScience: 1 },           // extra fame for the first science card of each voyage
  Nansen: { hold: 2, supplies: 1 },     // the ship holds this many more, and extra supplies at the start
  Henson: { obstacles: 1 },             // this many obstacles each voyage cost no extra supplies
  Shackleton: { promiseTimes: 2 },      // promise fame, won or lost, is multiplied by this
  Boyd: { firstPhoto: 1 },              // added to the number on the first photograph of each voyage
};
export const power = (p, key) => p.power?.[key] ?? 0;
