# fjs-and-ford-derby-game

Crumple derby: a cel-shaded demolition derby with Toyotas and Fords. Drive around an open island, find a derby, and be the last car running.

**[Play it here](https://zaiahgaming.github.io/fjs-and-ford-derby-game/)**

## What's in it

- **8 cars:** Toyota FJ, 100 Series, Sienna, Highlander and Tacoma; Ford Focus, F-150 and Crown Victoria
- **5 arenas:** a dirt bowl, a frozen lake, a scrapyard, a pier you can be knocked off, and a night track
- **An island to explore:** 3 races, ramps, traffic, day and night, and 50 golden lug nuts to find (25 unlocks gold paint)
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

## Files

- `cars.js` builds the cars
- `gfx.js` draws the comic-book look
- `places.js` builds the arenas and the island
- `net.js` handles online play
- `game.js` runs the physics, rivals, races and menus

Fan-made. Not connected to Toyota or Ford.
