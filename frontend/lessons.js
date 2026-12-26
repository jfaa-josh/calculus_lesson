// What happens inside each step: the graphs, buttons and sliders.

import { drawPlot } from "./plot.js";
import { loaded, save, state } from "./state.js";

const byId = (id) => document.getElementById(id);
const INK = "#111111";
const BLUE = "#257de0"; // the equation, or miles
const VIOLET = "#6a4ce2"; // its derivative, or speed
const RED = "#ec4647"; // days we didn't observe
const GRAY = "#7d8d9a"; // an equation before fitting
const DAYS = Array.from({ length: 365 }, (_, i) => i + 1);

let app; // navigation functions from app.js
let animation = 0;
let speed = 50;

export async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

export function stopAnimation() {
  cancelAnimationFrame(animation);
}

// Call draw(0..1) until it reaches 1.
function animate(milliseconds, draw, finish) {
  stopAnimation();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    draw(1);
    finish();
    return;
  }
  const started = performance.now();
  const frame = (now) => {
    const progress = Math.min(Math.max((now - started) / milliseconds, 0), 1);
    draw(progress);
    if (progress < 1) animation = requestAnimationFrame(frame);
    else finish();
  };
  animation = requestAnimationFrame(frame);
}

// ---------- Day-length graphs ----------

function dateText(day) {
  return new Date(Date.UTC(2025, 0, day)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

const MONTH_TICKS = Array.from({ length: 12 }, (_, month) => {
  const day = Math.round((Date.UTC(2025, month, 21) - Date.UTC(2025, 0, 1)) / 86400000) + 1;
  return [day, dateText(day)];
});
const DATE_AXIS = { min: 1, max: 365, ticks: MONTH_TICKS, title: "Date" };

function ticksBetween(min, max, step, text = String) {
  const ticks = [];
  for (let value = min; value <= max + step / 1000; value += step) ticks.push([value, text(value)]);
  return ticks;
}

function minutesAxis() {
  const { minutes } = loaded.lesson;
  const min = Math.floor((Math.min(...minutes) - 30) / 60) * 60;
  const max = Math.ceil((Math.max(...minutes) + 30) / 60) * 60;
  return { min, max, ticks: ticksBetween(min, max, 60), title: "Day length (minutes)" };
}

const signedText = (v) => (v > 0 ? `+${v}` : String(v).replace("-", "−"));
const CHANGE_AXIS = {
  min: -4, max: 4, title: "Change (minutes per day)",
  ticks: ticksBetween(-4, 4, 1, signedText),
};

// All 365 dots would blur into a solid line.
const ONE_PER_WEEK = DAYS.filter((day) => day % 7 === 0);
const pointsFor = (values, days = DAYS) => days.map((day) => [day, values[day - 1]]);
const isObserved = (day) => state.days.includes(day);
const observations = () => ({ kind: "x", name: "Observations", color: INK, points: pointsFor(loaded.lesson.minutes, state.days) });
const otherDays = () => ({
  kind: "dots", name: "Days you didn't observe (1 per week shown)", color: RED,
  points: pointsFor(loaded.lesson.minutes, ONE_PER_WEEK.filter((day) => !isObserved(day))),
});
const guessLine = (equation) => ({ kind: "line", name: equation.name, color: BLUE, width: 5, points: pointsFor(equation.guess) });
const fittedLine = (equation) => ({ kind: "line", name: equation.fittedName, color: BLUE, width: 5, points: pointsFor(equation.curve) });
const derivativeLine = () => ({
  kind: "line", name: "Derivative of the fitted sine", color: VIOLET, width: 5,
  points: pointsFor(loaded.lesson.equations.sine.derivative),
});

function drawMinutes(container, series, extra = {}) {
  drawPlot(container, {
    label: `Day length in ${state.city} through the year`,
    x: DATE_AXIS, y: minutesAxis(), series, showLegend: true,
    describeX: dateText, describeY: (v) => `${v.toFixed(1)} minutes`, ...extra,
  });
}

const changeText = (v) => `${v < 0 ? "−" : "+"}${Math.abs(v).toFixed(2)} minutes per day`;

function drawChange(container, series, extra = {}) {
  drawPlot(container, {
    label: `How fast day length changes in ${state.city} through the year`,
    x: DATE_AXIS, y: CHANGE_AXIS, series, showLegend: true,
    describeX: dateText, describeY: changeText, ...extra,
  });
}

// ---------- Tab 3: Data collection ----------

function hoursText(minutes) {
  const hours = Math.floor(minutes / 60);
  return `${hours} ${hours === 1 ? "hour" : "hours"}, ${minutes % 60} minutes`;
}

function drawSun() {
  const minutes = Number(byId("sun-slider").value);
  const angle = Math.PI * (1 - minutes / 720);
  const x = 300 + 240 * Math.cos(angle);
  const y = 190 - 150 * Math.sin(angle);
  const status = minutes === 0 ? "Sunrise: start!" : minutes === 720 ? "Sunset: stop!" : "Timing...";
  byId("sun-scene").innerHTML = `
    <svg viewBox="0 0 600 230" role="img" aria-label="Stopwatch: ${minutes} minutes">
      <rect width="600" height="230" rx="10" fill="#d8ecf6"/>
      <path d="M60,190A240,150 0 0 1 540,190" fill="none" stroke="#8fb8cc" stroke-width="2" stroke-dasharray="5 6"/>
      <circle cx="${x}" cy="${y}" r="24" fill="#ffc531" stroke="#e09b00" stroke-width="3"/>
      <path d="M0,190H600V220a10,10 0 0 1 -10,10H10a10,10 0 0 1 -10,-10Z" fill="#6fa86f"/>
      <text x="300" y="120" text-anchor="middle" class="watch">⏱ ${minutes} minutes</text>
      <text x="300" y="146" text-anchor="middle" class="watch-status">(${hoursText(minutes)})</text>
      <text x="300" y="172" text-anchor="middle" class="watch-status">${status}</text>
    </svg>`;
}

async function collectData() {
  const button = byId("collect");
  const city = byId("city").value;
  byId("collect-error").textContent = "";
  button.disabled = true;
  try {
    const [lesson, days] = await Promise.all([
      fetchJson(`/api/lesson?city=${encodeURIComponent(city)}`),
      fetchJson("/api/observations"),
    ]);
    loaded.lesson = lesson;
    // New data means the later day-length tabs start fresh.
    Object.assign(state, { city, days, candidate: null, choice: null, reached: 2 });
    delete state.done.fit;
    delete state.done.reveal;
    app.next();
  } catch {
    byId("collect-error").textContent = "That didn't work. Check that the website is still running, then try again.";
  } finally {
    button.disabled = false;
  }
}

// ---------- Tab 4: Modeling ----------

function drawModel() {
  const { equations } = loaded.lesson;
  const picked = state.choice !== null && state.choice === state.candidate;
  byId("equation-buttons").replaceChildren(...Object.entries(equations).map(([key, equation]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = `${key === state.choice ? "✓ " : ""}${equation.name}`;
    button.setAttribute("aria-pressed", String(key === state.candidate));
    button.addEventListener("click", () => {
      state.candidate = key;
      save();
      drawModel();
      app.updateNav();
      byId("equation-buttons").querySelector('[aria-pressed="true"]').focus();
    });
    return button;
  }));
  const equation = equations[state.candidate];
  const pick = byId("pick");
  pick.disabled = !equation;
  pick.classList.toggle("picked", picked);
  pick.textContent = picked ? `✓ You picked ${equation.name}!` : "Pick this equation";
  drawMinutes(byId("plot-model"), equation ? [guessLine(equation), observations()] : [observations()]);
}

function pickEquation() {
  if (state.choice !== state.candidate) {
    // A new pick has to be fitted and tested before moving on.
    state.choice = state.candidate;
    delete state.done.fit;
    delete state.done.reveal;
    state.reached = 3;
  }
  app.render();
}

// progress goes from 0 (the first guess) to 1 (fitted).
function drawFit(progress = state.done.fit ? 1 : 0) {
  const equation = loaded.lesson.equations[state.choice];
  const fitted = Boolean(state.done.fit);
  const moving = equation.guess.map((from, i) => from + (equation.curve[i] - from) * progress);
  const before = { ...guessLine(equation), name: `${equation.name} (before fitting)`, color: GRAY, width: 3, dash: "8 7" };
  drawMinutes(byId("plot-fit"), progress === 0 ? [guessLine(equation), observations()] : [
    before, { ...fittedLine(equation), points: pointsFor(moving) }, observations(),
  ]);
  if (progress === 0) byId("fit").disabled = false;
  byId("fit").hidden = fitted;
  byId("fit-note").hidden = !fitted;
  byId("fit-note").innerHTML = state.choice === "sine"
    ? "<strong>Now THAT'S a match!</strong> We'll call it our <strong>fitted sine</strong>."
    : "That's as close as this equation can get. Let's test it!";
}

// ---------- Tab 5: Validate ----------

function drawValidate() {
  const equation = loaded.lesson.equations[state.choice];
  const revealed = Boolean(state.done.reveal);
  const right = state.choice === "sine";
  byId("reveal").hidden = revealed;
  byId("validate-intro").hidden = revealed;
  drawMinutes(byId("plot-validate"), [fittedLine(equation), ...(revealed ? [otherDays()] : []), observations()]);

  const result = byId("validate-result");
  result.className = revealed ? (right ? "win" : "miss") : "";
  if (!revealed) {
    result.replaceChildren();
  } else if (right) {
    result.innerHTML = `
      <p class="shout">🎉 WE WON! WE PICKED THE RIGHT EQUATION AND IT WORKS!</p>
      <p><strong>WE CAN PREDICT THINGS WE DIDN'T OBSERVE. THIS IS USEFUL!</strong></p>`;
  } else {
    const worst = Math.max(...loaded.lesson.minutes.map((m, i) => Math.abs(m - equation.curve[i])));
    result.innerHTML = `
      <p class="shout">❌ Not this one!</p>
      <p>The red dots miss the line, by as much as ${Math.round(worst)} minutes. Scientists try again all the time!</p>
      <button type="button" class="action">Go back and try again</button>`;
    result.querySelector("button").addEventListener("click", () => app.goTo(3, 1));
  }
}

// ---------- Tab 6: Calculus fundamentals ----------

const HOUR_AXIS = { min: 0, max: 60, ticks: ticksBetween(0, 60, 10), title: "Time (minutes)" };
const MILES_AXIS = { min: 0, max: 70, ticks: ticksBetween(0, 70, 10), title: "Miles driven" };
const SPEED_AXIS = { min: 0, max: 80, ticks: ticksBetween(0, 80, 20), title: "Speed (miles per hour)" };
const driveText = { describeX: (v) => `${v} minutes`, height: 280 };
const minutesTo = (end) => Array.from({ length: 121 }, (_, i) => (end * i) / 120);

const milesAt = (minutes) => (speed * minutes) / 60;

function drawMilesDriven(container, end = 60, extra = {}) {
  drawPlot(container, {
    label: "Miles driven over time",
    x: HOUR_AXIS, y: MILES_AXIS, describeY: (v) => `${v.toFixed(1)} miles`, ...driveText,
    series: [
      { kind: "line", name: "Miles driven", color: BLUE, width: 4, points: end ? minutesTo(end).map((t) => [t, milesAt(t)]) : [] },
      ...(extra.series ?? []),
    ],
    title: extra.title, notes: extra.notes, showLegend: !extra.title,
  });
}

function drawSteadySpeed(container, extra = {}) {
  drawPlot(container, {
    label: `Speed over time: a flat line at ${speed} miles per hour`,
    x: HOUR_AXIS, y: SPEED_AXIS, describeY: (v) => `${v} miles per hour`, ...driveText,
    series: [
      ...(extra.series ?? []),
      { kind: "line", name: "Speed", color: VIOLET, width: 4, hover: extra.hover, points: [[0, speed], [60, speed]] },
    ],
    title: "Derivative: speed",
  });
}

function twoPlots(container) {
  const top = document.createElement("div");
  const bottom = document.createElement("div");
  container.replaceChildren(top, bottom);
  return [top, bottom];
}

function showSpeed() {
  for (const slider of document.querySelectorAll(".speed-slider")) slider.value = speed;
  document.querySelector(".speed-value").textContent = `${speed} miles per hour`;
}

function drawSpeedControl() {
  showSpeed();
  drawMilesDriven(byId("plot-drive"));
}

function drawDerivative() {
  const shown = Boolean(state.done.derivative);
  showSpeed();
  byId("speed-row").hidden = !shown;
  byId("show-derivative").hidden = shown;
  byId("derivative-note").hidden = !shown;
  drawMilesDriven(byId("plot-derivative-miles"), 60, { title: "Integral: miles driven" });
  if (shown) drawSteadySpeed(byId("plot-derivative-speed"));
}

function drawIntegral(end) {
  const done = Boolean(state.done.integral);
  const slider = byId("car-slider");
  slider.value = end;
  slider.disabled = !done;
  byId("show-integral").hidden = done;
  if (end === 0 && !done) byId("show-integral").disabled = false;
  byId("integral-note").hidden = !done;

  const area = end ? minutesTo(end).map((t) => [t, speed]) : [];
  drawSteadySpeed(byId("plot-integral-speed"), {
    hover: false,
    series: [{ kind: "area", name: "Miles added up", color: BLUE, points: area }],
  });
  const miles = milesAt(end);
  const late = end > 30;
  drawMilesDriven(byId("plot-integral-miles"), end, {
    title: "Integral: miles driven",
    series: [{ kind: "dots", name: "The car", color: BLUE, size: 9, hover: false, points: [[end, miles]] }],
    notes: [{
      x: end, y: miles, anchor: late ? "end" : "start", dx: late ? -14 : 14,
      lines: [`${miles.toFixed(1)} miles in ${end.toFixed(0)} minutes`],
    }],
  });
}

// Three simple drives: [minutes, value] corners of each graph.
const DRIVES = {
  slow: {
    speed: [[0, 20], [60, 20]], miles: [[0, 0], [60, 20]],
    speedText: "a low flat line", milesText: "a gentle climb",
  },
  fast: {
    speed: [[0, 60], [60, 60]], miles: [[0, 0], [60, 60]],
    speedText: "a high flat line", milesText: "a steep climb",
  },
  stop: {
    speed: [[0, 60], [20, 60], [20, 0], [40, 0], [40, 60], [60, 60]], miles: [[0, 0], [20, 20], [40, 20], [60, 40]],
    speedText: "high, then zero, then high again", milesText: "a climb, then flat, then another climb",
  },
};

const PUZZLES = [
  {
    key: "matchSpeed", given: "miles", choose: "speed", answer: "stop", order: ["fast", "stop", "slow"],
    question: "Here are the <strong>miles</strong> for one drive. Which <strong>speed</strong> graph goes with it?",
    right: "<strong>Yes!</strong> Steep miles mean fast. Flat miles mean stopped. Speed is the <strong>derivative</strong> of miles.",
    wrong: {
      fast: "Not quite. This car never stops. What is the car doing when the miles are flat?",
      slow: "Not quite. This car never stops. What is the car doing when the miles are flat?",
    },
  },
  {
    key: "matchMiles", given: "speed", choose: "miles", answer: "fast", order: ["slow", "stop", "fast"],
    question: "Now here is the <strong>speed</strong>. Which <strong>miles</strong> graph goes with it?",
    right: "<strong>Yes!</strong> 60 miles per hour for an hour adds up to 60 miles. Miles are the <strong>integral</strong> of speed.",
    wrong: {
      slow: "Not quite. This car only goes 20 miles in an hour. How far would 60 miles per hour take you?",
      stop: "Not quite. These miles go flat, so this car stopped. Does the speed ever drop to zero?",
    },
  },
];
// These start fresh on every visit. Only the unlocked Next button is remembered.
let puzzle = 0;
let guess = null;
let found = false; // this puzzle's answer was found during this visit

function drawMatchGraph(container, drive, kind, extra) {
  const miles = kind === "miles";
  drawPlot(container, {
    label: `${miles ? "Miles" : "Speed"} graph: ${DRIVES[drive][`${kind}Text`]}`,
    x: { ...HOUR_AXIS, ticks: ticksBetween(0, 60, 20) },
    y: { min: 0, max: 80, ticks: ticksBetween(0, 80, 20), title: miles ? "Miles driven" : "Miles per hour" },
    series: [{ kind: "line", name: kind, color: miles ? BLUE : VIOLET, width: 5, points: DRIVES[drive][kind] }],
    ...extra,
  });
}

function drawMatch() {
  const { given, choose, answer, order, question, right, wrong } = PUZZLES[puzzle];
  const correct = guess === answer;
  byId("match-question").innerHTML = question;
  drawMatchGraph(byId("plot-match"), answer, given, {
    height: 260, title: given === "miles" ? "Integral: miles driven" : "Derivative: speed",
  });
  byId("match-choices").replaceChildren(...order.map((drive, index) => {
    const button = document.createElement("button");
    const picture = document.createElement("span");
    const caption = document.createElement("span");
    const mark = drive !== guess ? "" : correct ? "right" : "wrong";
    button.type = "button";
    button.className = mark;
    button.dataset.drive = drive;
    caption.textContent = `${{ right: "✓ ", wrong: "✗ " }[mark] ?? ""}${"ABC"[index]}`;
    drawMatchGraph(picture, drive, choose, { width: 320, height: 210 });
    button.append(caption, picture);
    button.addEventListener("click", () => chooseMatch(drive));
    return button;
  }));
  byId("match-note").hidden = !guess;
  byId("match-note").innerHTML = correct ? right : wrong[guess] ?? "";
  byId("match-flip").hidden = !found || puzzle === PUZZLES.length - 1;
}

function chooseMatch(drive) {
  const { key, answer } = PUZZLES[puzzle];
  guess = drive;
  if (drive === answer) {
    found = true;
    finish(key, drawMatch);
  } else {
    drawMatch();
  }
  byId("match-choices").querySelector(`[data-drive="${drive}"]`).focus({ preventScroll: true });
}

function startMatch(index = 0) {
  puzzle = index;
  guess = null;
  found = false;
  drawMatch();
}

function flipMatch() {
  startMatch(1);
  window.scrollTo({ top: 0 });
}

// ---------- Tab 7: Why calculus? ----------

// A made-up drive: [minute, miles per hour]. The car stops from minute 21 to 31.
const DRIVE = [[0, 0], [7, 70], [14, 70], [21, 0], [31, 0], [37, 30], [42, 10], [50, 70], [60, 76]];

// Each piece is half of a cosine wave, so both the speed and its exact integral are simple.
function carAt(minute) {
  let miles = 0;
  for (let i = 1; i < DRIVE.length; i++) {
    const [start, from] = DRIVE[i - 1];
    const [end, to] = DRIVE[i];
    const length = end - start;
    const t = Math.min(minute - start, length);
    const turn = Math.PI / length;
    const middle = (from + to) / 2;
    const swing = (from - to) / 2;
    miles += (middle * t + (swing * Math.sin(turn * t)) / turn) / 60;
    if (minute <= end) return { miles, speed: middle + swing * Math.cos(turn * t) };
  }
  throw new RangeError(`No driving data for minute ${minute}`);
}
const carSpeed = (minute) => Math.max(carAt(minute).speed, 0);
const carMiles = (minute) => carAt(minute).miles;
const carPoints = (value, end = 60) => Array.from({ length: 241 }, (_, i) => [(end * i) / 240, value((end * i) / 240)]);

function drawCarSpeed(container, extra = []) {
  drawPlot(container, {
    title: "Derivative: speed",
    label: "Speed of a car that speeds up, slows down and stops for a while",
    x: HOUR_AXIS, y: SPEED_AXIS, showLegend: true,
    series: [
      ...extra,
      { kind: "line", name: "Speed equation", color: VIOLET, width: 4, points: carPoints(carSpeed) },
      { kind: "x", name: "Speed data (made up)", color: INK, points: ticksBetween(0, 60, 3).map(([t]) => [t, carSpeed(t)]) },
    ],
    describeY: (v) => `${v.toFixed(0)} miles per hour`, ...driveText, describeX: (v) => `${Math.round(v)} minutes`,
  });
}

function drawCar(end) {
  drawCarSpeed(byId("plot-car-speed"), end ? [{ kind: "area", name: "Miles added up", color: BLUE, points: carPoints(carSpeed, end) }] : []);
  byId("plot-car-miles").replaceChildren();
  if (end === null) return;
  const miles = carMiles(end);
  const late = end > 8;
  drawPlot(byId("plot-car-miles"), {
    title: "Integral: miles driven",
    label: `Miles driven. After ${Math.round(end)} minutes the car has gone ${miles.toFixed(1)} miles.`,
    x: HOUR_AXIS, y: { ...MILES_AXIS, max: 40, ticks: ticksBetween(0, 40, 10) },
    series: [
      { kind: "line", name: "Miles driven", color: BLUE, width: 4, points: end ? carPoints(carMiles, end) : [] },
      { kind: "dots", name: "Total so far", color: BLUE, size: 11, hover: false, points: [[end, miles]] },
    ],
    notes: [{ x: end, y: miles, lines: [`${miles.toFixed(0)} miles`], anchor: late ? "end" : "start", dx: late ? -14 : 14 }],
    describeY: (v) => `${v.toFixed(1)} miles`, ...driveText, describeX: (v) => `${Math.round(v)} minutes`,
  });
}

function drawIntegrateCar() {
  const done = Boolean(state.done.car);
  byId("integrate-car").hidden = done;
  byId("time-control").hidden = !done;
  byId("car-note").hidden = !done;
  byId("car-total").textContent = carMiles(60).toFixed(0);
  const end = Number(byId("time-slider").value);
  byId("time-value").textContent = `${end} minutes`;
  drawCar(done ? end : null);
}

// ---------- Tab 8: Back to daylength ----------

function drawWave() {
  const { sine } = loaded.lesson.equations;
  const day = Number(byId("day-slider").value);
  const minutes = sine.curve[day - 1];
  const change = sine.derivative[day - 1];
  const rounded = Math.abs(change).toFixed(1);
  byId("day-value").textContent = dateText(day);
  byId("day-readout").textContent = rounded === "0.0"
    ? `Around ${dateText(day)}, the days are barely changing.`
    : `Around ${dateText(day)}, the days get ${rounded} minutes ${change > 0 ? "longer" : "shorter"} each day.`;

  const tangent = [Math.max(day - 40, 1), Math.min(day + 40, 365)].map((d) => [d, minutes + change * (d - day)]);
  const dot = (y, color) => ({ kind: "dots", name: "Your day", color, size: 8, legend: false, hover: false, points: [[day, y]] });
  drawMinutes(byId("plot-sine"), [
    fittedLine(sine),
    { kind: "line", name: "How steep it is", color: INK, width: 2.5, hover: false, points: tangent },
    dot(minutes, BLUE),
  ], { height: 280, guides: [day] });
  drawChange(byId("plot-sine-derivative"), [derivativeLine(), dot(change, VIOLET)], { height: 280, guides: [day] });
}

function drawCompare(stepName) {
  const { equations, changes } = loaded.lesson;
  const [top, bottom] = twoPlots(document.querySelector(`[data-step="${stepName}"] .plots-compare`));
  const labels = stepName === "landmarks" ? seasonLabels() : { top: {}, bottom: {} };
  drawMinutes(top, [fittedLine(equations.sine), otherDays(), observations()], labels.top);
  drawChange(bottom, [
    derivativeLine(),
    { kind: "dots", name: "Real change (1 day per week shown)", color: RED, points: pointsFor(changes, ONE_PER_WEEK) },
  ], labels.bottom);
}

function seasonLabels() {
  const { equations, minutes, seasons } = loaded.lesson;
  const { spring, summer, fall, winter } = seasons;
  const rate = equations.sine.derivative;
  const length = (day) => `${dateText(day)}: ${Math.round(minutes[day - 1])} min`;
  const change = (day) => {
    const size = Math.abs(rate[day - 1]).toFixed(1);
    return `${size === "0.0" ? "" : rate[day - 1] < 0 ? "−" : "+"}${size} min/day`;
  };
  const above = (day, values, lines, extra) => ({ x: day, y: values[day - 1], lines, ...extra });
  const guides = [spring, summer, fall, winter];

  // Extra space at the edges makes room for the labels.
  const axis = minutesAxis();
  const min = axis.min - 60;
  return {
    top: {
      guides, height: 400, y: { ...axis, min, ticks: ticksBetween(min, axis.max, 60) },
      notes: [
        above(spring, minutes, ["Spring equinox", "Middle-length day", length(spring)], { anchor: "end", dx: -14 }),
        above(summer, minutes, ["Summer solstice", "Longest day", length(summer)], { below: true, gap: 62 }),
        above(fall, minutes, ["Fall equinox", "Middle-length day", length(fall)], { anchor: "start", dx: 14 }),
        above(winter, minutes, ["Winter solstice: shortest day", length(winter)], { anchor: "end", dx: 24, below: true }),
      ],
    },
    bottom: {
      guides, height: 400, y: { ...CHANGE_AXIS, min: -5, max: 5, ticks: ticksBetween(-5, 5, 1, signedText) },
      notes: [
        above(spring, rate, ["Spring equinox", `Growing fastest: ${change(spring)}`]),
        above(summer, rate, ["Summer solstice", `Almost no change: ${change(summer)}`], { anchor: "end", dx: -14, below: true }),
        above(fall, rate, ["Fall equinox", `Shrinking fastest: ${change(fall)}`], { below: true }),
        above(winter, rate, ["Winter solstice", `Almost no change: ${change(winter)}`], { anchor: "end", dx: -14 }),
      ],
    },
  };
}

// ---------- Connecting steps to the page ----------

const drawings = {
  stopwatch: drawSun,
  observed: () => drawMinutes(byId("plot-observed"), [observations()]),
  model: drawModel,
  fit: () => drawFit(),
  validate: drawValidate,
  drive: drawSpeedControl,
  derivative: drawDerivative,
  match: () => startMatch(),
  integral: () => drawIntegral(state.done.integral ? 60 : 0),
  "real-car": () => drawCarSpeed(byId("plot-real-car")),
  integrate: drawIntegrateCar,
  wave: drawWave,
  compare: () => drawCompare("compare"),
  message: () => drawCompare("message"),
  landmarks: () => drawCompare("landmarks"),
  thanks: () => {
    const fastest = Math.max(...loaded.lesson.changes.map(Math.abs));
    byId("fastest-rate").textContent = fastest.toFixed(1);
  },
};

export function showStep(name) {
  for (const span of document.querySelectorAll(".city-name")) span.textContent = state.city ?? "";
  drawings[name]?.();
}

// What the student still has to do before moving on, or null.
export function waitingFor(name) {
  const { done } = state;
  if (name === "collect" && !loaded.lesson) return 'Press "Collect Data" to keep going.';
  if (name === "model" && (!state.choice || state.candidate !== state.choice)) return 'Try the equations, then pick one to keep going.';
  if (name === "fit" && !done.fit) return 'Press "Fit" to keep going.';
  if (name === "validate" && !done.reveal) return "Press the button to test your equation.";
  if (name === "validate" && state.choice !== "sine") return "Go back and try a different equation.";
  if (name === "derivative" && !done.derivative) return 'Press "Take the derivative" to keep going.';
  if (name === "integral" && !done.integral) return 'Press "Integrate" to keep going.';
  if (name === "match" && !(done.matchSpeed && done.matchMiles)) return "Find both matches to keep going.";
  if (name === "integrate" && !done.car) return 'Press "Integrate" to keep going.';
  return null;
}

function finish(key, draw) {
  state.done[key] = true;
  save();
  draw();
  app.updateNav();
}

export async function setUpLessons(navigation) {
  app = navigation;

  byId("sun-slider").addEventListener("input", drawSun);
  byId("collect").addEventListener("click", collectData);
  byId("pick").addEventListener("click", pickEquation);
  byId("reveal").addEventListener("click", () => finish("reveal", drawValidate));
  byId("fit").addEventListener("click", () => {
    byId("fit").disabled = true;
    animate(2000, drawFit, () => finish("fit", drawFit));
  });
  for (const slider of document.querySelectorAll(".speed-slider")) {
    slider.addEventListener("input", () => {
      speed = Number(slider.value);
      if (slider.classList.contains("vertical")) drawDerivative();
      else drawSpeedControl();
    });
  }
  byId("match-flip").addEventListener("click", flipMatch);
  byId("show-derivative").addEventListener("click", () => finish("derivative", drawDerivative));
  byId("show-integral").addEventListener("click", () => {
    byId("show-integral").disabled = true;
    animate(4000, (p) => drawIntegral(p * 60), () => finish("integral", () => drawIntegral(60)));
  });
  byId("car-slider").addEventListener("input", () => drawIntegral(Number(byId("car-slider").value)));
  byId("integrate-car").addEventListener("click", () => {
    byId("integrate-car").hidden = true;
    animate(4000, (p) => drawCar(p * 60), () => finish("car", drawIntegrateCar));
  });
  byId("time-slider").addEventListener("input", drawIntegrateCar);
  byId("day-slider").addEventListener("input", drawWave);

  try {
    const cities = await fetchJson("/api/cities");
    byId("city").replaceChildren(...cities.map((city) => new Option(city, city, false, city === state.city)));
  } catch {
    byId("collect-error").textContent = "The city list didn't load. Check that the website is still running, then refresh.";
  }
}
