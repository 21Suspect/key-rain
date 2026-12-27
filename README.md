# Key Rain

Falling notes, projected onto a real piano. A projector above the keyboard lights up the keys you have to press, and the notes fall towards them. Key Rain listens to the piano over MIDI and waits until you play the right keys.

- **124 songs**, from easy tunes to Chopin, Beethoven and ragtime, plus your own MIDI files
- **Practise one hand** while the other plays by itself, slow a song down, or repeat a part
- **21 animated looks**, such as Black Hole, Neon City, Aurora and Starry Night
- **Lines up with your keyboard**: drag the corners of the picture onto the keys, even if the projector covers only part of them
- **Sound** from the piano itself, the Mac or the projector

![Black Hole look](looks/blackhole.webp) ![Neon City look](looks/neoncity.webp) ![Aurora look](looks/aurora.webp)

## What you need

- A Mac with Google Chrome
- Python 3 and Apple's Command Line Tools (`xcode-select --install`)
- A piano or keyboard with MIDI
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
| `styles.js`, `looks.js` | The animated looks |
| `songs.js` | Built-in songs and the MIDI file reader |
| `classical.js` | Pieces from the Mutopia Project |
| `sound.swift` | Piano sound on the Mac's or projector's speaker |

## Music credits

The pieces in `classical.js` were converted from MIDI files of the [Mutopia Project](https://www.mutopiaproject.org). Each entry names the person who typeset it and its licence: public domain, [CC BY](https://creativecommons.org/licenses/by/3.0/) or [CC BY-SA](https://creativecommons.org/licenses/by-sa/4.0/) in the version stated there. The changes made are listed at the top of the file. Pieces under CC BY-SA stay under that licence.
