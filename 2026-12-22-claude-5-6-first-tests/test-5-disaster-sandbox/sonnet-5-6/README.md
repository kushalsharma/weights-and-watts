# Ruin Bay: a disaster sandbox

A small 3D coastal city that you can wreck in the browser with a meteor, an earthquake,
a tornado or a tsunami.

## Run

```
./start.sh
```

This starts a local server on http://localhost:4173/ and opens it in Chrome
(`npm start` does the same). If the port is busy it takes the next one.
`--no-open` and `--port N` are available.

It needs Node and a browser with WebGL2 and hardware acceleration. There is nothing to
install: the compiled simulation and the one library are included.

## Controls

| Input | Action |
| --- | --- |
| Left click | Unleash the selected disaster at that spot |
| `1` `2` `3` `4` | Meteor, earthquake, tornado, tsunami |
| `[` `]` | Weaker, stronger (S, M, L) |
| `Space` | Slow motion on/off |
| `P` | Pause (the camera still moves) |
| `R` | Rebuild the city |
| Left drag | Orbit |
| Right drag | Look around |
| Middle drag, or `Shift` + left drag | Pan |
| Mouse wheel | Zoom toward the cursor |
| `W` `A` `S` `D` or arrows | Fly (`Q` down, `E` up, `Shift` faster) |
| `C` | Cinematic orbit |
| `V` or `Home` | Reset the view |
| `M` | Sound on/off |
| `F` | Frame-rate readout |
| `H` | Hide the interface |
| `?` or `F1` | Help (`Esc` closes it) |

Sound starts with your first click or key press, because browsers require that.

A tsunami comes in from the sea, lined up with where you click. The water draws back
first and the wave lands a few seconds later.

## How it works

| Path | Contents |
| --- | --- |
| `native/` | Simulation in C++: rigid bodies, structural collapse, shallow water, fire, hazards |
| `public/sim.wasm` | The compiled simulation, run in a Web Worker |
| `public/js/city.js` | Procedural city generator |
| `public/js/render/` | Renderer and shaders (buildings, water, particles, tornado, post effects) |
| `public/js/synth.js` | Every sound, synthesised from code |
| `public/vendor/` | three.js (MIT licence included) |

No model, texture, image or sound files are used: all of them are generated in code.

## Development

```
npm test              # headless run of each disaster, with step timings
native/build.sh       # rebuild sim.wasm; needs zig (pip install ziglang)
```
