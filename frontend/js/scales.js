// Musical vocabulary. Every scale here is consonant enough that
// *any* combination of its notes sounds calm — key to a relaxing result.

export const SCALES = {
  pentatonicMajor: { label: 'Pentatonic Major (bright, open)', steps: [0, 2, 4, 7, 9] },
  pentatonicMinor: { label: 'Pentatonic Minor (soft, reflective)', steps: [0, 3, 5, 7, 10] },
  lydian:          { label: 'Lydian (dreamy, floating)', steps: [0, 2, 4, 6, 7, 9, 11] },
  dorian:          { label: 'Dorian (warm, earthy)', steps: [0, 2, 3, 5, 7, 9, 10] },
  hirajoshi:       { label: 'Hirajōshi (Japanese garden)', steps: [0, 2, 3, 7, 8] },
};

export const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const noteName = (m) => KEYS[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

/** Scale-degree index (can exceed scale length → next octaves) to semitones. */
export function degreeToSemitones(steps, idx) {
  const len = steps.length;
  const oct = Math.floor(idx / len);
  const i = ((idx % len) + len) % len;
  return steps[i] + 12 * oct;
}

/** Build a soft chord by stacking every other scale degree (works for 5- and 7-note scales). */
export function chordSemitones(steps, degree, size = 3) {
  const notes = [];
  for (let k = 0; k < size; k++) notes.push(degreeToSemitones(steps, degree + 2 * k));
  return notes;
}
