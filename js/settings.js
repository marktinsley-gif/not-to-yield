// The game's name and every number the rules have not settled. Change them here,
// or in the app under Numbers before starting a game.

export const GAME_NAME = 'Not to Yield';
export const GAME_SUBTITLE = 'An Age of Polar Exploration';

export const DEFAULTS = {
  // Starting position
  startMoney: 5,
  seatMoney: [0, 1, 2, 3], // extra starting money for whoever goes first, second, third and fourth, to make up for the turn order
  startSupplies: 2,
  startCrew: 4,
  startShip: 4,
  maxCrew: 8,
  handLimit: 6,
  cardCopies: 1, // when a deck runs low, another set of its cards is shuffled in
  // Home
  spots: { sponsors: 3, supplies: 3, techMarket: 2, sciMarket: 2, workshop: 2, training: 2, recruitment: 1, lecture: 1 },
  sponsorBase: 3,
  sponsorPerPublicity: 1,
  supplyPrice: 1,
  trainingCost: 3,
  recruitCost: 4,
  oddJobs: 1,
  marketPrices: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5], // one card on show for each price
  buyLimit: 2,
  spendSupply: 1,
  spendMoney: 2,
  spendPush: 1,
  // Ice
  iceSpots: { research: 2, photograph: 1, depot: 1 },
  marchByNavigation: [1, 1, 2, 2, 2, 3],
  terrainExtra: { clear: 0, blizzard: 1, crevasses: 2, water: 2 },
  campSupplies: 1,
  readingFame: 1,
  uniqueScience: 1, // 1: a player can't play a science card they have played before; 0: they can
  setFame: 6,
  depotFame: 1,
  // Terrain mix: how many of every 20 tiles are of each kind
  terrain: {
    passage: { clear: 10, blizzard: 4, crevasses: 0, water: 6 },
    north: { clear: 9, blizzard: 4, crevasses: 2, water: 5 },
    south: { clear: 10, blizzard: 5, crevasses: 5, water: 0 },
  },
  blockedTiles: 3,
  // Photographs: number on the token by distance, and what they pay
  photoNumbers: { near: 2, middle: 3, far: 4, furthest: 5 }, // spaces 2-5, 6-9, 10-13, 14 and beyond
  photoFameByPublicity: [0, 0, 1, 1, 2, 2],
  photoMoneyTimes: 2,
  photoRule: 1, // 0: a lecture pays fame or money; 1: both; 2: fame when taken, and a lecture pays like sponsors plus the numbers
  // Fame for reaching a goal, 1st to 4th player
  goals: { passage: [28, 18, 12, 8], north: [40, 26, 16, 10], south: [52, 34, 22, 14] },
  goalsToEnd: 3,
  // Promises to your backers (js/promises.js): 1 to play with them. For each size: fame and money if kept, fame lost if broken
  promises: 1,
  promisePay: { modest: [2, 2, 1], solid: [4, 3, 2], bold: [6, 4, 3] },
  powers: 0, // 1: each explorer has a starting power (js/powers.js); chosen when setting up a game
  sharedEnd: 1, // 1: goals reached by anyone count towards the end; 0: one player must reach them all
  turnLimit: 0, // a shorter game: it ends once everyone has had this many turns; 0 for no limit
  // The level gained for beating your personal best
  bestLevels: 1,
  manyCrew: 1, // 1: several crew in one turn on Odd jobs and Make camp, and on March over terrain already face up; 2: on any March (for comparison only)
};

/** What the Numbers screen shows: [heading, [[path, label], ...]]. */
export const EDITABLE = [
  ['Starting position', [
    ['startMoney', 'Money'], ['seatMoney', 'Extra money, first player to fourth'], ['startSupplies', 'Supplies'], ['startCrew', 'Crew, with the captain'], ['startShip', 'Supplies the first ship holds'],
    ['maxCrew', 'Most crew you can have'], ['handLimit', 'Hand limit'], ['cardCopies', 'Copies of each card at the start'],
  ]],
  ['Spots at home', [
    ['spots.sponsors', 'Sponsors'], ['spots.supplies', 'Supplies'], ['spots.techMarket', 'Technology market'], ['spots.sciMarket', 'Science market'],
    ['spots.workshop', 'Workshop'], ['spots.training', 'Training'], ['spots.recruitment', 'Recruitment'], ['spots.lecture', 'Lecture hall'],
  ]],
  ['Money', [
    ['sponsorBase', 'Sponsors pay'], ['sponsorPerPublicity', 'Extra for each publicity level'], ['oddJobs', 'Odd jobs pay'],
    ['supplyPrice', 'Price of 1 supply'], ['trainingCost', 'Training costs'], ['recruitCost', 'Recruitment costs'], ['marketPrices', 'Market prices, left to right'],
  ]],
  ['Spending a card', [['spendSupply', 'Supply symbol gives'], ['spendMoney', 'Money symbol gives'], ['spendPush', 'Push symbol gives']]],
  ['Spots on the ice', [['iceSpots.research', 'Research'], ['iceSpots.photograph', 'Photograph'], ['iceSpots.depot', 'Build a depot']]],
  ['Marching', [
    ['marchByNavigation', 'Spaces for each March, navigation 0 to 5'], ['terrainExtra.blizzard', 'Blizzard, extra supplies'],
    ['terrainExtra.crevasses', 'Crevasses, extra supplies'], ['terrainExtra.water', 'Open water, extra supplies'], ['campSupplies', 'Make camp gives'],
    ['blockedTiles', 'Blocked tiles in the Passage (0 to 6)'],
  ]],
  ['Fame', [
    ['goals.passage', 'Northwest Passage, 1st to 4th'], ['goals.north', 'North Pole, 1st to 4th'], ['goals.south', 'South Pole, 1st to 4th'],
    ['uniqueScience', 'Play each science card only once: 1 for yes, 0 for no'], ['readingFame', 'Basic reading'], ['setFame', 'Set of all four sciences'], ['depotFame', 'Using somebody’s depot'],
  ]],
  ['Photographs', [
    ['photoNumbers.near', 'Token on spaces 2 to 5'], ['photoNumbers.middle', 'Token on spaces 6 to 9'], ['photoNumbers.far', 'Token on spaces 10 to 13'],
    ['photoNumbers.furthest', 'Token on spaces 14 and beyond'], ['photoFameByPublicity', 'Extra fame, publicity 0 to 5'], ['photoMoneyTimes', 'Money for each number on the token'], ['photoRule', 'A lecture pays: 1 for fame and money, 0 for one of them'],
  ]],
  ['Promises to your backers', [['promises', 'Play with promises: 1 for yes, 0 for no'], ['promisePay.modest', 'Modest: fame, money, fame lost'], ['promisePay.solid', 'Solid: fame, money, fame lost'], ['promisePay.bold', 'Bold: fame, money, fame lost']]],
  ['Length and levels', [['goalsToEnd', 'Goals reached to end the game'], ['sharedEnd', 'Who must reach them: 1 for anyone, 0 for one player'], ['turnLimit', 'Turns each before the game ends (0 for no limit)'], ['bestLevels', 'Levels for beating your best'], ['manyCrew', 'Several crew in one turn: 1 for yes, 0 for no']]],
];

export const getPath = (o, path) => path.split('.').reduce((a, k) => a?.[k], o);
export function setPath(o, path, v) {
  const ks = path.split('.');
  const last = ks.pop();
  ks.reduce((a, k) => a[k], o)[last] = v;
}
export const freshSettings = () => structuredClone(DEFAULTS);
