// Everything a player can pick when designing a game.
// IMPORTANT: the order of these lists is part of every shared game code.
// Add new things at the END of a list, never in the middle.

export const WORLDS = ['forest', 'space', 'ocean', 'city', 'desert', 'arctic', 'volcano', 'candy'] as const;
export const RIDES = ['car', 'spaceship', 'skateboard', 'plane', 'boat', 'bike', 'dragon', 'ufo'] as const;
export const HEROES_LIST = ['astronaut', 'ninja', 'robot', 'wizard', 'pirate', 'superhero', 'alien', 'cat'] as const;
export const ENEMIES = ['meteors', 'monsters', 'lasers', 'boulders', 'ghosts', 'fireballs', 'snowballs', 'sharks'] as const;
export const GOALS = ['coins', 'stars', 'gems', 'hearts', 'candy', 'trophies'] as const;

export type WorldId = (typeof WORLDS)[number];
export type RideId = (typeof RIDES)[number];
export type HeroId = (typeof HEROES_LIST)[number];
export type EnemyId = (typeof ENEMIES)[number];
export type GoalId = (typeof GOALS)[number];

export type Design = {
  world: WorldId;
  ride: RideId;
  hero: HeroId;
  enemy: EnemyId;
  goal: GoalId;
  name: string;
};

export const LABEL: Record<WorldId | RideId | HeroId | EnemyId, string> = {
  forest: 'Forest', space: 'Space', ocean: 'Ocean', city: 'City',
  desert: 'Desert', arctic: 'Arctic', volcano: 'Volcano', candy: 'Candy Land',
  car: 'Race Car', spaceship: 'Spaceship', skateboard: 'Hoverboard', plane: 'Plane',
  boat: 'Speedboat', bike: 'Cyber Bike', dragon: 'Dragon', ufo: 'UFO',
  astronaut: 'Astronaut', ninja: 'Ninja', robot: 'Robot', wizard: 'Wizard',
  pirate: 'Pirate', superhero: 'Superhero', alien: 'Alien', cat: 'Cat',
  meteors: 'Meteors', monsters: 'Monsters', lasers: 'Laser Drones', boulders: 'Boulders',
  ghosts: 'Ghosts', fireballs: 'Fireballs', snowballs: 'Snowballs', sharks: 'Sharks',
};

export const GOAL_LABEL: Record<GoalId, string> = {
  coins: 'Coins', stars: 'Stars', gems: 'Gems', hearts: 'Hearts', candy: 'Candy', trophies: 'Trophies',
};

/** What a game is called when the player skips naming it. */
export const NO_NAME = 'My Game';
/** The game's name, or nothing if it was never given a proper one. A single letter just looks like a mistake. */
export const properName = (name: string) => (name.trim().length > 1 && name !== NO_NAME ? name.trim() : '');
