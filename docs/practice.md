# Practice and keyboard layout

**English** · [简体中文](practice.zh-CN.md) · [Home](../README.md)

| Row | Left hand | Right hand | Degrees |
| --- | --- | --- | --- |
| Number | 1 2 3 4 5 | 6 7 8 9 0 | 2 3 4 5 6 |
| Upper | Q W E R T | Y U I O P | 4 5 6 7 1 |
| Home | A S D F G | H J K L ; | 6 7 1 2 3 |
| Lower | Z X C V B | N M , . / | 1 2 3 4 5 |

Read each hand from the bottom row up, left to right. In **Movable do**, D and K are degree 1. The first MIDI key signature determines do (la-based minor). Without a signature, the player estimates do from pitch counts. It keeps the opening key through modulations. Adjust **1 =** to correct it. In **Fixed do**, D is C3 and K is C5. Local storage remembers the mode globally and corrections per MIDI file.

⇧ raises a note by a semitone with Shift. ↑ and ↓ indicate automatic octave changes during practice. Hover over a Full Score cell to see actual pitches. Play a key and its shifted version in succession if they occur together. Free Play uses the same base keys and supports clicking the piano. Existing MIDI scores update automatically. Select the original input layout when pasting older text scores.

The two hands have separate cursors in **Wait for Me** mode. An early correct note counts immediately. The overall position tracks the earliest incomplete chord.

For imported MIDI, the player honors hand metadata written by the importer. For other files it estimates the left hand from the lowest average track pitch or uses middle C for a single track. Check the result before practicing.

## Bundled exercises

The player synthesizes its audio locally. The following public-domain score editions are the sources for the short practice arrangements in `src/exercises.js`.

- Beethoven, [Symphony No. 9](https://imslp.org/wiki/Symphony_No.9,_Op.125_(Beethoven,_Ludwig_van)), Schott, 1826. Finale theme in C.
- Beethoven, [Für Elise](https://imslp.org/wiki/Fur_elise), Nohl, 1867. Simplified opening.
- Bach, [The Well-Tempered Clavier, Book I](https://imslp.org/wiki/Bach_gesellschaft), Kroll, 1866. BWV 846, opening measures.
