# fjs-and-ford-derby-game

Crumple derby: a cel-shaded demolition derby with Toyotas and Fords. Drive around an open island, find a derby, and be the last car running.

**[Play it here](https://zaiahgaming.github.io/fjs-and-ford-derby-game/)**

## What's in it

- **14 cars:** Toyota FJ, 100 Series, Sienna, Highlander, Tacoma, Supra and Prius; Ford Focus, F-150, Crown Victoria, Mustang, Bronco, Explorer and Transit
- **5 arenas:** a dirt bowl, a frozen lake, a scrapyard, a pier you can be knocked off, and a night track
- **An island to explore:** a city, a small town, a farm, a harbour, a snowy mountain, a desert canyon and a beach, with 4 races, ramps, day and night, and 50 golden lug nuts to find (25 unlocks gold paint)
- **Islanders:** drivers who keep to their lane, brake and honk, a school bus, an ice cream truck, and people on foot who always jump clear (they can never be hit)
- **Ways to play:** solo, split screen, or online with a room code (up to 8 players)

## Controls

| | Player 1 | Player 2 (split screen) | Gamepad |
|---|---|---|---|
| Drive | WASD (or arrows when solo) | Arrows | Stick and triggers |
| Boost | Shift (left Shift in split screen) | Right Shift | A |
| Slide | Space | Enter | B |

E enters a derby or race, M opens the map, T calls the tow truck, C changes camera, R looks back, H honks, N mutes, P pauses. Phones get an on-screen stick and buttons.

## Run it

There is nothing to build. Put these files on any web server and open `index.html`. It loads three.js and its fonts from the internet.

## Online play

One player makes a room and shares the five-character code. The host starts the derbies. Races are for solo and split screen only.

On a normal website the game uses the free public [PeerJS](https://peerjs.com) service to introduce players, then connects them directly to each other. That means players in a room can see each other's IP address, and some school or work networks block it.

## Player names

Type any name you like. A basic filter swaps rude ones for "Player", both for you and for names sent by other people online. No filter catches everything, and it is best not to use your real name.

The filter's word list comes from the [List of Dirty, Naughty, Obscene, and Otherwise Bad Words](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) (CC BY 4.0). It is stored here as scrambled codes, so the words themselves can't be read in the files.

## Files

- `cars.js` builds the cars, and `cars.webp` holds their garage pictures
- `gfx.js` draws the comic-book look
- `places.js` builds the arenas
- `kit.js` has the island's models: trees, buildings, boats, people
- `island.js` shapes the land and puts everything on it
- `folk.js` runs the traffic and the people
- `words.js` is the name filter
- `net.js` handles online play
- `game.js` runs the physics, rivals, races and menus

Fan-made. Not connected to Toyota or Ford.
