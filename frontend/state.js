// The student's progress. It is saved in the browser so a refresh keeps it.

const KEY = "calculus-lesson-v1";
const START = {
  tab: 0, // the open tab
  step: 0, // the open step in that tab
  reached: 0, // the furthest unlocked tab
  unlocked: false, // a teacher opened every tab
  city: null,
  days: null, // the 30 observed day numbers
  candidate: null, // the equation being tried
  choice: null, // the equation picked
  done: {}, // buttons already pressed
};

function load() {
  try {
    return { ...structuredClone(START), ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return structuredClone(START);
  }
}

export const state = load();

// Loaded from the back end: data and equations for state.city.
export const loaded = { lesson: null };

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Private browsing can block storage. The lesson still works without it.
  }
}

export function clearProgress() {
  Object.assign(state, structuredClone(START));
  loaded.lesson = null;
  save();
}
