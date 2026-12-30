# fjs-and-ford-derby-game

Crumple derby: a cel-shaded demolition derby with Toyotas and Fords. Drive around four open islands, find a derby, and be the last car running.

**[Play it here](https://zaiahgaming.github.io/fjs-and-ford-derby-game/)**

## What's in it

- **22 cars:** Toyota FJ, 100 Series, Sienna, Highlander, Tacoma, Supra, Prius, Tundra, FJ40, Corolla AE86 and MR2; Ford Focus, F-150, Crown Victoria, Mustang, Bronco, Explorer, Transit, Model T, GT40, Maverick and '32 Hot Rod
- **5 arenas:** a dirt bowl, a frozen lake, a scrapyard, a pier you can be knocked off, and a night track
- **Four islands to explore, joined by five long sea bridges:**
  - *Dent Island:* a city, a small town, a farm, a harbour, a snowy mountain, a desert canyon and a beach
  - *Timber Island:* a redwood forest with a lake, a sawmill and a tree big enough to drive through
  - *Cinder Island:* a smoking volcano with a road up to the crater, hot springs and a village
  - *Rocket Island:* a runway, a giant ramp, and a rocket that takes off and lands every 100 seconds
- **Out in the world:** 8 races (one crosses every island), 19 ramps, day and night, whales, jets, and 100 golden lug nuts to find (25 unlocks gold paint)
- **Snowmen on the mountain** that come apart when you hit them: the snowballs bounce, roll downhill and burst
- **31 goals:** ramps to jump, sights to see, cows to herd, snowmen to bowl over and more. Pick one and a star on the map leads you there; finishing goals unlocks four new paints
- **Islanders:** drivers who keep to their lane, brake and honk, a school bus, an ice cream truck, and people on foot who always jump clear (they can never be hit)
- **Real-world crowds:** the mix of people follows the 2020 US Census, and their skin colors come from measured ranges (see Sources)
- **Ways to play:** solo, split screen, in the shared open world online (up to 12 players in each world), or in a private room with a code (up to 8 players)

## Controls

| | Player 1 | Player 2 (split screen) | Gamepad |
|---|---|---|---|
| Drive | WASD (or arrows when solo) | Arrows | Stick and triggers |
| Boost | Shift (left Shift in split screen) | Right Shift | A |
| Slide | Space | Enter | B |

E enters a derby or race, M opens the map, G shows your goals, T calls the tow truck, C changes camera, R looks back, H honks, N mutes, P pauses. Phones get touch controls: a thumb stick that appears wherever you touch the left side, or arrows and pedals. Pick one in the garage or on the pause screen.

## Graphics settings

The Settings tab in the garage has a graphics level (Auto, Low, Medium, High or Ultra) and a resolution (Auto, or 50% to 150% of your screen). Both can also be changed on the pause screen. Auto lowers them by itself if the game runs slowly.

## Run it

There is nothing to build. Put these files on any web server and open `index.html`. It loads three.js and its fonts from the internet.

## Your own server

`server.js` serves the game and carries online play for everyone who opens it from there. It needs only Node 18 or newer:

```
node server.js
```

It prints the address to open, for example `http://192.168.0.10:8484/`. Any device on the same network can then play together. Players talk to the server and not to each other, so they don't see each other's IP address.

## The public page's go-between

`worker.js` does the same job as `server.js` on [Cloudflare Workers](https://workers.cloudflare.com), so players on the public page don't have to connect to each other. `wrangler.jsonc` holds its settings, and Cloudflare deploys it from this repository. It only accepts players from the address in `ORIGIN`. Its address is `CLOUD` in `net.js`. If it can't be reached, for example because the free daily limit is used up, players connect directly instead.

## Online play

**Everything is online by default.** "Explore the islands" and "Quick derby" both put you in a shared world with whoever is playing right now. The code is built in, so nobody has to share one. World 1 fills up first, then World 2, up to World 6. If the game can't get online it lets you play anyway and keeps trying. To play alone, choose Offline under Players. Split screen is always offline.

**Derbies and races:** anybody can start one. It stays open for ten seconds, and everyone driving on the islands gets a button to join from wherever they are. Whoever started it can press again to begin right away. If nobody else is free, it starts at once with computer rivals. You can't join one that is already running.

Other drivers are on the map: pick one to travel to them. The first player in a world carries it for the others, and when they leave another player takes over after a few seconds. There is no chat, only honking.

**Private room:** one player makes a room and shares the five-character code. The host starts the derbies and races, and everyone in the room joins in. If there are fewer than six players, computer rivals fill the empty places.

On a normal website the game uses the free public [PeerJS](https://peerjs.com) service to introduce players, then connects them directly to each other. That means players in the same room or world can see each other's IP address, and some school or work networks block it.

## Player names

Type any name you like. A basic filter swaps rude ones for "Player", both for you and for names sent by other people online. No filter catches everything, and it is best not to use your real name.

The filter's word list comes from the [List of Dirty, Naughty, Obscene, and Otherwise Bad Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) (CC BY 4.0). It is stored here as scrambled codes, so the words themselves can't be read in the files.

## Sources for the people

- **Shares:** [2020 Census](https://www.census.gov/library/stories/2021/08/improved-race-ethnicity-measures-reveal-united-states-population-much-more-multiracial.html) race and Hispanic origin figures.
- **Skin colors:** lightness and color ranges measured with a skin color meter, grouped by the race each volunteer reported, from an [Identity and Data Sciences Laboratory talk](https://mdtf.org/publications/EAB2023_SkinToneSRM.pdf). Every color is brightened by the same amount to suit the game's sunlight.
- The talk's ranges cover White, Black, Hispanic and Asian volunteers. Native and multiracial islanders use the overlap between those groups, which is our estimate.

Skin color varies a lot within every group, so the game picks from the whole range. Hairstyles and clothes are made up.

## Files

- `cars.js` builds the cars, and `cars.webp` holds their garage pictures
- `gfx.js` draws the comic-book look
- `places.js` builds the arenas
- `kit.js` has the island's models: trees, buildings, boats, people
- `island.js` shapes the land and puts everything on Dent Island
- `isles.js` has the three outer islands, their bridges, and what moves out there
- `folk.js` runs the traffic and the people
- `goals.js` keeps track of the goals
- `words.js` is the name filter
- `net.js` handles online play
- `game.js` runs the physics, rivals, races and menus

Fan-made. Not connected to Toyota or Ford.
