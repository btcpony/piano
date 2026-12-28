# Score import

**English** · [简体中文](import.zh-CN.md) · [Home](../README.md)

## Optional dependencies

The browser player works on its own. Use Python 3.11+ for the import script. MusicXML and MIDI indexing use only the Python standard library.

For image recognition, install [Audiveris](https://github.com/Audiveris/audiveris/releases) separately and set up Pillow from the project root:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

The script checks the `AUDIVERIS` environment variable, then `tools/Audiveris.app`, the macOS Applications folder and finally the system path. `AUDIVERIS` must point to the executable.

## Convert a score

Run the following commands from the project root. Add `--confirm` to review page order and set the title interactively.

```sh
python3 scripts/score_import.py --title "Piano study" 1.png 2.png 10.png
python3 scripts/score_import.py --keep-order first.jpg last.jpg
python3 scripts/score_import.py --separate a.pdf b.pdf
python3 scripts/score_import.py --bpm 80 corrected.mxl
python3 scripts/score_import.py --help
```

The default treats multiple files as one score in numeric filename order. Use `--confirm` for an interactive order check. `--open` launches the player on macOS. A failed page prevents publication of an incomplete piece. Each successful conversion writes a MIDI and a report. Repeated MIDI content is deduplicated. A title that has no suitable ASCII slug gets a stable `score-` identifier. The original title stays visible in the player.

## Local folders

| Path | Contents |
| --- | --- |
| `library/` | MIDI files, original display titles and generated browser cache |
| `results/` | Timestamped runs with order.txt, review.txt, score.mid, notes.json and recognition data |
| `corrections/` | Optional manual corrections for matching inputs |
| `tools/` | Optional local Audiveris installation |
| `archive/` | Previous exports kept during migration |

Keep scans, working files and private music out of published folders. The generated `library/index.js` contains complete MIDI data. To update GitHub Pages, publish the rebuilt catalog at that path and reload after deployment. Treat the generated JavaScript catalog as executable code. Copy only trusted MIDI files into the library and rebuild it with `--reindex`. Use `--migrate` to collect MIDI files from existing runs in `results/`.

Place an empty `.no-library` file beside an archived `score.mid` to exclude it from future migrations.

## Check the result

When a separate solo staff accompanies a two-staff piano part, the importer uses the piano staves for the hands and reports the excluded part. Check the result if the source has multiple instruments.

Review the meter, clef changes, accidentals, octave markings and page boundaries. The importer reads common piano layouts, uses a single tempo and does not automatically expand repeats or resolve ties across separate images. Complex scores may need editing. Inspect the Audiveris project, correct the score, export MusicXML and import it again. Use `--raw` to bypass saved corrections.

The editable notes file uses staff 1 for the right hand and 2 for the left. Middle C is MIDI 60. Start ticks and durations use 480 ticks per quarter note. To reimport an edited file, pass its path to the script.
