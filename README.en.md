# 飞 · Fly

[Play online](https://www.ohmygame.ai/g/fly) · [Download fei.html](https://github.com/dogxii/fei/releases/latest/download/fei.html) · [中文](README.md) · [Dogxi](https://dogxi.me/)

Pick the kite and start at Ridge. Let go of the controls and listen as the wind quiets between the firs.

The city comes into view just beyond the pass.

![A black kite glides between snow-covered ridges toward the city at dawn](docs/ridge.jpg)

Fly is a 3D bird flight simulator built with Three.js. Fly as a gull, peregrine falcon or black kite. Weave between towers, follow a train across a meadow or land in the snow. Time and weather change as you fly. You can also pick a time of day and weather in Settings.

## Play locally

Download [fei.html](https://github.com/dogxii/fei/releases/latest/download/fei.html) and open it in a WebGL 2 browser to play offline.

To work on the source, start a static server in the repository root and open [127.0.0.1:8000](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

The repository includes the original textures, title artwork, sound effects, avatar and Three.js. Edit a file and reload the page. No build step is needed.

## Controls

| Action | Keyboard and mouse | Touch |
| --- | --- | --- |
| Steer | A / D | Drag left or right |
| Dive or land | Hold W | Drag down and hold |
| Take off or climb | S | Drag up |
| Flap | Space | Tap |
| Boost | Hold Shift | Hold two fingers down |
| Roll at altitude | Q / E, hold to repeat | Swipe sideways twice in the same direction |
| Look around | Right-drag | Hold still to hover, then drag |
| Change view | V | Open the pause menu |
| Pause | Esc or P | Tap with two fingers |

After landing, release W and press it again to walk. On touchscreens, lift your finger and drag down again. Use a standard gamepad to see its bindings in Settings.

| Downtown at dusk | Tracks in the snow |
| --- | --- |
| ![A gull flies between office windows toward a suspension bridge](docs/city.jpg) | ![A black kite walks with folded wings, leaving a trail of footprints in the snow](docs/tracks.jpg) |

## Reading the code

- [The entry point](src/main.js) connects input, simulation and rendering. Start with [flight](src/entities/flight.js) and [wing strokes](src/entities/stroke.js) to see how the bird moves.
- [Wing contact](src/entities/wingContact.js) checks when the outermost feather on either wing touches the water. [The wake](src/entities/waterline.js) keeps the ripples in place after the bird flies on.
- [The surroundings](src/entities/ambience.js) track nearby trees, cars and bridges. [The audio mix](src/systems/audio.js) uses that information to shape the wind, rustling leaves and traffic.

## License

[MIT](LICENSE) © [Dogxi](https://dogxi.me/) · [Asset terms](docs/assets.md) · [Three.js license](src/lib/LICENSE.three)
