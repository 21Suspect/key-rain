# Key Rain

Falling notes, projected onto a real piano. A projector above the keyboard lights up the keys you have to press, and the notes fall towards them. Key Rain listens to the piano over MIDI and waits until you play the right keys.

[![Demo: glowing notes fall onto the keys of a piano in different looks](demo.webp)](https://www.youtube.com/watch?v=9ctQOYHWY8o)

**[▶ Watch the full video on YouTube (3:14)](https://www.youtube.com/watch?v=9ctQOYHWY8o):** how it works, how to hang the projector and how to line it up with your phone. The room is a 3D animation, the notes and looks are the real app.

- **124 songs**, from easy tunes to Chopin, Beethoven and ragtime, plus your own MIDI files
- **Practise one hand** while the other plays by itself, slow a song down, or repeat a part
- **33 animated looks**, sorted from calm (Zen Garden, Sky Lanterns) to extreme (Wormhole, Supernova). All backgrounds move: 3D scenes, water and ink with real physics
- **Random** look: melts from one look into the next where the melody or rhythm of the song changes, and by itself in free play
- **Learn mode:** shows which parts went wrong and drills them, slowly at first and faster as they get clean
- **Record and replay** what you play, and practise it like any other song
- **Free play:** no song, the light follows your touch, your chords and the pedal
- **Phone as remote control:** open the same address on the phone
- **Lines up with your keyboard**: drag the corners of the picture onto the keys, even if the projector covers only part of them
- **Sound** from the piano itself, or through any speaker or headphones of the Mac, with six piano sounds you can tune (pitch, brightness, room, touch)
- **Full screen** with F
- **Line up with your phone:** its camera finds the keys and moves the picture onto them (the two devices talk through `link.php` on fabianvinke.com; only the position is sent, never a picture)

![Black Hole look](looks/blackhole.webp) ![Neon City look](looks/neoncity.webp) ![Aurora look](looks/aurora.webp)

## What you need

- A Mac with Google Chrome
- Python 3 and Apple's Command Line Tools (`xcode-select --install`)
- A piano or keyboard with MIDI
- GarageBand, opened once, for its Steinway recordings (without it you hear the simple system piano)
- A projector as a second screen (optional: it also works on the Mac's screen)

## Start

1. Download or clone this repository.
2. Double-click `Start Key Rain.command`. The first start builds the small sound program.
3. Allow MIDI when Chrome asks.
4. Click **Open on beamer**, then line the picture up with your keys in **Settings**.

The default position fits the author's own setup (a Roland Fantom, keys G1 to A6), so you will need to line it up once.

## Your own songs

Click **Open a MIDI file…** under the song menu. `index.html` also loads an optional `my-songs.js` for private songs. That file is not included, so the browser reports it as missing. This is harmless.

## Files

| File | What it does |
|---|---|
| `app.js` | Song playback, MIDI, calibration, controls |
| `learn.js` | Learn mode, recording, free play |
| `remote.js`, `phone.html`, `phone.js`, `camera.js`, `worker.js` | The phone: remote control and camera line-up |
| `styles.js`, `looks.js`, `looks2.js`, `looks3d.js` | The animated looks |
| `edges.js` | The edge around the notes, one for every look |
| `sim.js` | Water and ink physics on the graphics card |
| `random.js` | Finds the sections of a song and changes the look there |
| `awake.js` | Keeps the Mac awake while you play |
| `songs.js` | Built-in songs and the MIDI file reader |
| `classical.js` | Pieces from the Mutopia Project |
| `sound.swift` | Piano sounds on the chosen speaker |

## Music credits

The pieces in `classical.js` were converted from MIDI files of the [Mutopia Project](https://www.mutopiaproject.org). Each entry names the person who typeset it and its licence: public domain, [CC BY](https://creativecommons.org/licenses/by/3.0/) or [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/) in the version stated there. The changes made are listed at the top of the file. Pieces under CC BY-SA stay under that licence.
