/* Captions of the film, in seconds.  One list drives three things: the text drawn into the film's
   frames (film/film.js), the transcript on the page (js/figures.js) and the WebVTT file written by
   explainer/build/render_video.mjs.  The film has no sound, so the captions carry the narration.
   [D-ex-film] [D-ex-captions] */
(function () {
  "use strict";
  var S = (window.S2R = window.S2R || {});
  S.filmMeta = { fps: 30, duration: 247, width: 1920, height: 1080, title: "A rhythm that keeps itself alive" };
  S.captions = [
    // the phenomenon
    { t0: 0.5, t1: 4.6, text: "A small simulated circuit. Each row is one cell, each tick a spike." },
    { t0: 5.0, t1: 9.2, text: "Fifty minutes in, the same cells fire together, 14 times a second." },
    { t0: 9.6, t1: 13.6, text: "Nobody told it to. And once the rhythm exists, it protects itself." },
    // the circuit and its one rule
    { t0: 20.4, t1: 27.6, text: "The model: eight populations of excitatory and inhibitory cells, joined by 24 contacts." },
    { t0: 28.4, t1: 36.4, text: "Kick it and it rings briefly, then falls silent. The contacts are too weak to carry a rhythm." },
    { t0: 37.4, t1: 45.4, text: "One rule: a contact grows when the populations it joins are active in step. Otherwise it relaxes back." },
    // how the rhythm arrives
    { t0: 46.4, t1: 51.6, text: "Now let it run on background noise alone, and watch the contacts." },
    { t0: 52.0, t1: 58.4, text: "Faint ripples strengthen the contacts a little. Stronger contacts make longer ripples." },
    { t0: 58.8, t1: 64.8, text: "After 380 seconds the circuit can hold a rhythm. By 454 it is doing so on its own." },
    { t0: 65.4, t1: 71.8, text: "Of 24 circuits wired at random, 20 got there unaided. A 30-second shared input tipped the rest." },
    // the idea
    { t0: 72.4, t1: 77.8, text: "Stuart Kauffman has a name for this: the adjacent possible. What already exists decides what can happen next." },
    { t0: 78.2, t1: 82.8, text: "But a new possibility can vanish after it happens once. Only what keeps itself going becomes ground for the next." },
    // the question
    { t0: 83.4, t1: 88.4, text: "Strong contacts make the rhythm possible. That much is textbook." },
    { t0: 88.8, t1: 94.6, text: "The open question is the arrow back: does the rhythm keep its own contacts strong?" },
    // the decisive test
    { t0: 95.4, t1: 101.0, text: "The test: take a circuit with a mature rhythm and make two copies. Leave one alone." },
    { t0: 101.4, t1: 106.6, text: "In the other, scramble only the timing between populations." },
    { t0: 107.4, t1: 112.8, text: "Each population keeps its average activity, its variability and its own 14 Hz rhythm." },
    { t0: 113.2, t1: 118.4, text: "Only their coordination is lost. The signal the learning rule reads falls to 1.4%." },
    { t0: 118.8, t1: 124.0, text: "With nothing to hold them up, the scrambled copy’s contacts fade, minute by minute." },
    { t0: 124.4, t1: 128.8, text: "After 200 seconds they are too weak to carry a rhythm." },
    { t0: 129.4, t1: 134.4, text: "Stop the scramble, and the rhythm does not come back." },
    { t0: 135.0, t1: 140.4, text: "Repeat with the contacts frozen: same scramble, and the rhythm returns at once." },
    { t0: 140.8, t1: 145.6, text: "So the scramble does no damage of its own. It only stops the upkeep." },
    // dose and rescue
    { t0: 146.4, t1: 152.4, text: "Across 24 circuits, the longer the scramble lasts, the fewer can still hold a rhythm." },
    { t0: 152.8, t1: 157.2, text: "After 300 seconds, none can. With contacts frozen, all can." },
    { t0: 157.8, t1: 164.6, text: "Put the contacts back by hand, or replay the original timing for a minute, and the rhythm returns." },
    // resistance and spread
    { t0: 165.4, t1: 171.0, text: "The loop is hard to break. Remove half of what it learned, and it grows back." },
    { t0: 171.4, t1: 174.6, text: "Scramble it half of the time, and nothing is lost." },
    { t0: 175.0, t1: 178.6, text: "Typically 15 of 24 contacts must be reset before it stops." },
    { t0: 178.8, t1: 186.0, text: "And it opens the next possibility. A weaker neighbouring patch grew a rhythm of its own in 33 of 34 pairs." },
    // what limits the loop
    { t0: 187.0, t1: 192.2, text: "All along, one thing was imposed on the circuit: a ceiling on how strong a contact can get." },
    { t0: 192.6, t1: 199.8, text: "Without the ceiling the contacts keep climbing until activity is pinned at the top. The rhythm is gone within a minute." },
    { t0: 201.4, t1: 207.6, text: "So swap the ceiling for a brake: each population turns itself down when it fluctuates too much." },
    { t0: 208.0, t1: 214.0, text: "Now the contacts stop on their own, at a balance. The rhythm is weaker, and it holds." },
    { t0: 214.9, t1: 220.3, text: "Run the test again. With the brake, scrambling removes the rhythm and freezing saves it, as before." },
    { t0: 220.7, t1: 226.0, text: "Let the regulator turn activity up as well, and the rhythm survives the scramble. The limit decides." },
    // readings and limits
    { t0: 227.0, t1: 234.4, text: "A rhythm that builds itself is one picture of development. One that will not stop is one picture of disease." },
    { t0: 234.8, t1: 240.4, text: "This is a small rate model, not a brain. It shows that the logic can hold together." }
  ];
})();
