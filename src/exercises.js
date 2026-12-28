(() => {
  function piece(title, source, step, mel, bass) {
    let notes = [],
      i = 0;
    for (let a of mel) {
      let [p, len = 1] = Array.isArray(a) ? a : [a];
      notes.push({ p, t: i * step, d: len * step * 0.95, v: 0.9 });
      i += len;
    }
    for (let [at, ...chord] of bass)
      for (let p of chord) notes.push({ p, t: at * step, d: step * 1.9, v: 0.48, back: true });
    return { get title() { return title(); }, get source() { return source(); }, events: group(notes) };
  }
  let bach = [],
    base = [];
  for (let chord of [
    [48, 52, 55, 60, 64],
    [48, 50, 57, 62, 65],
    [47, 50, 55, 62, 65],
    [48, 52, 55, 60, 64],
  ])
    for (let j = 0; j < 2; j++) {
      let [a, b, c, d, e] = chord;
      for (let [q, p] of [a, b, c, d, e, c, d, e].entries())
        bach.push({ p, t: bach.length * 205, d: q === 0 ? 1640 : q === 1 ? 1435 : 320, v: 0.72 });
    }
  const library = [
    piece(
      () => localize("Ode to Joy", "欢乐颂"),
      () => localize("Beethoven · Symphony No. 9, finale · Schott 1826 · Simplified in C", "贝多芬 · 第九交响曲终乐章主题 · Schott 1826 · C 调简编"),
      480,
      [
        64,
        64,
        65,
        67,
        67,
        65,
        64,
        62,
        60,
        60,
        62,
        64,
        [64, 1.5],
        [62, 0.5],
        [62, 2],
        64,
        64,
        65,
        67,
        67,
        65,
        64,
        62,
        60,
        60,
        62,
        64,
        [62, 1.5],
        [60, 0.5],
        [60, 2],
      ],
      [
        [0, 36, 48, 55],
        [2, 43, 53],
        [4, 36, 52],
        [6, 43, 55],
        [8, 41, 53],
        [10, 36, 55],
        [12, 43, 55],
        [14, 38, 53],
        [16, 36, 48],
        [18, 43, 53],
        [20, 36, 52],
        [22, 43, 55],
        [24, 41, 53],
        [26, 36, 55],
        [28, 43, 53],
        [30, 36, 48, 55],
      ],
    ),
    piece(
      () => localize("Für Elise", "致爱丽丝"),
      () => localize("Beethoven · WoO 59 · Nohl 1867 · Simplified opening", "贝多芬 · WoO 59 · Nohl 1867 · 开头简编"),
      245,
      [
        76,
        75,
        76,
        75,
        76,
        71,
        74,
        72,
        [69, 3],
        60,
        64,
        69,
        [71, 3],
        64,
        68,
        71,
        [72, 3],
        64,
        76,
        75,
        76,
        75,
        76,
        71,
        74,
        72,
        [69, 3],
        60,
        64,
        69,
        [71, 3],
        64,
        72,
        71,
        [69, 4],
      ],
      [
        [8, 45, 52, 57],
        [14, 40, 52, 56],
        [20, 45, 52, 57],
        [32, 45, 52, 57],
        [38, 40, 52, 56],
        [44, 45, 52, 57],
      ],
    ),
    {
      get title() { return localize("Prelude in C Major", "C 大调前奏曲"); },
      get source() { return localize("Bach · BWV 846 · Kroll 1866 · First four bars", "巴赫 · BWV 846 · Kroll 1866 · 前四小节"); },
      events: group(bach),
    },
  ];

  window.pianoExercises = library.map((s, i) => Object.assign(s, { id: "base-" + i }));
})();
