# Key Piano

Practice piano on a computer keyboard. Notes fall toward a 61-key piano, with green cues for the left hand and purple cues for the right. The interface is in Simplified Chinese.

![Practice screen with falling notes and a split keyboard](docs/preview.png)

## Start playing

Open **index.html** in a desktop browser. Keep the `src/` directory next to it. The three bundled exercises work without a server, a build step, or an account.

1. Open **曲库** to choose a piece. Use **看全谱** to jump to a group of notes.
2. Rest your index fingers on **F** and **J**. Press the highlighted keys. A plus sign means a chord.
3. Choose **等我弹** to practice at your own pace. Each hand advances independently. **跟节奏** keeps time and skips missed notes. Only **自动示范** plays the notes for you.

Press Space to pause. Choose **自由弹** to play freely. Practice mappings vary by piece. Notes outside C2–C7 can limit interactive practice.

## Add music

Use **导入曲谱** to load a local MIDI file. The browser attempts to remember it on that device. To keep a file in the project library, put it in `library/` and run:

```sh
python3 scripts/score_import.py --reindex
```

Open the local `index.html` to see the updated catalog. The offline catalog is separate from the bundled exercises.

To recognize printed scores from images, install the [optional recognition tools](docs/import.md). Pass the pages of one piece together on the command line.

```sh
python3 scripts/score_import.py --title "My Etude" page-1.png page-2.png
```

## Project layout

| Path | Purpose |
| --- | --- |
| `index.html` | Practice screen |
| `src/` | Browser code, audio, styles, MIDI parser, keyboard mapping and exercises |
| `scripts/score_import.py` | Optical music recognition, conversion and library indexing |
| `tests/` | Offline Python and Node.js tests |
| `docs/` | Import instructions, keyboard layout and source credits |

## Development

Run these commands from the project root with Python 3.11 or later and Node.js 22 or later. The tests use standard libraries and synthetic notes. They do not require Audiveris.

```sh
python3 -m unittest discover -s tests
node --test tests/score.test.js
```

## Sharing

The Git ignore rules exclude local music, generated indexes, scans, correction records, previous exports and external tools. Keep personal files under the ignored directories listed in [the import guide](docs/import.md). Review `git status --short` before publishing. A public copy can run from just `index.html` and `src/`. The local catalog refreshes only when opened from disk. Never serve your entire working directory as a public website.

See [keyboard layout and exercise sources](docs/practice.md).
