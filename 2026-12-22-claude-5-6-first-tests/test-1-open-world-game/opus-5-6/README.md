# The Unlit Sky

An endless open-world exploration game for the browser, made with three.js.

    npm start

Needs Node 18 or newer. There is nothing to install and nothing to build. The game opens at
http://localhost:5173 (or the next free port, which is printed). `NO_OPEN=1 npm start` does not open
a browser, and `PORT=8080 npm start` picks the port. Add `?seed=1234` to the address for a certain world.

## The idea

The beacon towers went dark and took the constellations with them. Gather motes of light, climb the
towers and light them again. Every beacon gives back a named constellation, uncovers the map around
it, marks new places and becomes somewhere you can travel to. In between there are ruins with relics
and chests, villages with rumours, songstones, windgates, great trees, camps and fallen stars.

## Controls

| Key | Does |
| --- | --- |
| W A S D or arrows, mouse | Move, look |
| Shift | Sprint, swim faster, dive while gliding |
| Space | Jump. In the air: open or fold the glider. On a wall: leap up |
| S + Space on a wall | Jump away from it |
| Walk into a wall | Climb |
| C or Ctrl | Let go of a wall, fold the glider |
| E, F or left click | Use, talk, take |
| M or Tab | Map (choose a lit beacon or a village you have visited to travel there) |
| J | Journal |
| X or Caps Lock | Walk or run |
| Mouse wheel | Camera distance |
| H | Hide the display |
| Esc or P | Pause, settings |

Gamepad: left stick moves, right stick looks, A jumps and glides, B or right trigger sprints, X uses,
Y lets go, Back opens the map, Start pauses.

The journey saves itself in the browser.

## Where things are

`serve.mjs` is the server. `src/world` makes the land in web workers, `src/render` draws it,
`src/entities` sculpts the people and animals, `src/life` moves them, `src/player` is the traveller,
and `src/game` holds the quest, weather, map, sound and screens. `vendor` holds three.js, the only
outside code. Every model, texture and sound is made by the code when the game starts.
