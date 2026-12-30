# Key Piano

**English** · [简体中文](README.zh-CN.md)

Practice piano on a computer keyboard. Notes fall toward a 61-key piano, with green cues for the left hand and purple cues for the right. The player opens in English. Choose **中文** in the top right for Simplified Chinese, or **English** to switch back. The browser remembers your choice when local storage is available.

![Practice screen with falling notes and a split keyboard](docs/preview.png)

## Start playing

Open **index.html** in a desktop browser. Keep the `src/` directory next to it. The three bundled exercises work without a server, a build step, or an account.

1. Open **Library** to choose a piece. Use **Full Score** to jump to a group of notes.
2. Rest your index fingers on **F** and **J**. Press the highlighted keys. A plus sign means a chord.
3. Choose **Wait for Me** to practice at your own pace. Each hand advances independently. **Play in Time** keeps time and skips missed notes. Only **Demo** plays the notes for you.

Press Space to pause. Choose **Free Play** to play freely. Choose **Movable do** (default) or **Fixed do**. Both keep the same hand layout across pieces and parts.

## Add music

Use **Import** to load a local MIDI file. The browser attempts to remember it on that device. To keep a file in the project library, put it in `library/` and run:

```sh
python3 scripts/score_import.py --reindex
```

Local files check for changes every four seconds. On GitHub Pages, publish the updated `library/index.js` alongside `index.html` and `src/`, keeping the folder structure. Reload the page after deployment. The player reads the catalog relative to the page URL, including under a project path such as `/piano/`.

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

**A published catalog includes the full MIDI data.** Ignoring `.mid` files does not hide the music embedded in `library/index.js`. Publish only pieces you can share. Review `git ls-files library` and `git status --short` before pushing. To distribute only the three bundled exercises, copy just `index.html` and `src/` to a separate site.

See [keyboard layout and exercise sources](docs/practice.md).
