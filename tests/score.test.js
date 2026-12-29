const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { test } = require("node:test");

const context = vm.createContext({ window: {} });
for (const name of ["i18n", "score", "exercises"]) {
  vm.runInContext(fs.readFileSync(__dirname + "/../src/" + name + ".js", "utf8"), context);
}
test("61 piano keys and separate hand zones", () => {
  assert.equal(vm.runInContext("fixedKeys.size", context), 61);
  assert.equal(vm.runInContext("new Set(fixedKeys.values()).size", context), 61);
  assert.equal(vm.runInContext("[...halves[0]].some(k=>halves[1].includes(k))", context), false);
  assert.equal(context.window.pianoExercises.length, 3);
});
test("parse a chord with running status and reject incomplete data", () => {
  const data = Uint8Array.from([
    77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96, 77, 84, 114, 107, 0, 0, 0, 18, 0, 144, 60, 100,
    0, 64, 90, 96, 128, 60, 0, 0, 64, 0, 0, 255, 47, 0,
  ]);
  const events = context.parseMidi(data);
  assert.equal(events.length, 1);
  assert.equal(events[0].notes.length, 2);
  assert.equal(events[0].notes[0].d, 500);
  assert.throws(() => context.parseMidi(data.slice(0, 20)));
});

test("exercise titles and parser errors follow the selected language", () => {
  const exercise = context.window.pianoExercises[0];
  assert.equal(exercise.title, "Ode to Joy");
  assert.throws(() => context.parseMidi(new Uint8Array()), /Incomplete MIDI file/);
  try {
    vm.runInContext("chinese = true", context);
    assert.equal(exercise.title, "欢乐颂");
    assert.throws(() => context.parseMidi(new Uint8Array()), /文件不完整/);
  } finally {
    vm.runInContext("chinese = false", context);
  }
});

test("wide MIDI ranges keep all original pitches playable, including chords", () => {
  const notes = Array.from({ length: 42 }, (_, j) => ({ p: 26 + j, side: 0 }));
  const layout = context.fingering(notes, 0);
  assert.equal([...layout.values()].filter(Boolean).length, 40);
  assert(context.fingering([{p: 98}], 1).get(98));
  for (const note of notes) note.key = layout.get(note.p);
  const chord = [...notes.filter(n => !n.key), ...notes.filter(n => n.key).slice(0, 5)];
  const pitches = chord.map(n => n.p);
  context.fillChordKeys(chord);
  assert(chord.every(n => n.key));
  assert.equal(new Set(chord.map(n => n.key.at(-1))).size, chord.length);
  assert.deepEqual(chord.map(n => n.p), pitches);
});

test("a chord does not require pressing one physical key twice with Shift", () => {
  const notes = ["F", "⇧F", "1"].map(key => ({key, side: 0}));
  context.fillChordKeys(notes);
  assert.equal(new Set(notes.map(n => n.key.at(-1))).size, 3);
  assert.equal(notes[2].key, "1");
});
