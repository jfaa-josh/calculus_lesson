// What happens inside each step: the graphs, buttons and sliders.

import { drawPlot } from "./plot.js";
import { loaded, save, state } from "./state.js";

const byId = (id) => document.getElementById(id);
const INK = "#111111";
const BLUE = "#257de0"; // the equation, or miles
const VIOLET = "#6a4ce2"; // its derivative, or speed
const RED = "#ec4647"; // days we didn't observe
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

const CHANGE_AXIS = {
  min: -4, max: 4, title: "Change (minutes per day)",
  ticks: ticksBetween(-4, 4, 1, (v) => (v > 0 ? `+${v}` : String(v).replace("-", "−"))),
};

const pointsFor = (values, days = DAYS) => days.map((day) => [day, values[day - 1]]);
const isObserved = (day) => state.days.includes(day);
const observations = () => ({ kind: "x", name: "Observations", color: INK, points: pointsFor(loaded.lesson.minutes, state.days) });
const otherDays = () => ({
  kind: "dots", name: "Days you didn't observe", color: RED,
  points: pointsFor(loaded.lesson.minutes, DAYS.filter((day) => !isObserved(day))),
});
// Wide enough that dots landing on a line don't hide it.
const UNDER_DOTS = 11;
const equationLine = (equation, width = 5) => ({ kind: "line", name: `${equation.name} equation`, color: BLUE, width, points: pointsFor(equation.curve) });
const derivativeLine = (extra = {}) => ({
  kind: "line", name: "Derivative (our prediction)", color: VIOLET, width: 5,
  points: pointsFor(loaded.lesson.equations.sine.derivativeCurve), ...extra,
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

function showEquation(container, lines) {
  container.replaceChildren(...lines.map((line) => {
    const row = document.createElement("div");
    row.textContent = line;
    return row;
  }));
}

// ---------- Tab 3: Data collection ----------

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
      <text x="300" y="150" text-anchor="middle" class="watch-status">${status}</text>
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
  byId("equation-buttons").replaceChildren(...Object.entries(equations).map(([key, equation]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = equation.name;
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
  showEquation(byId("model-equation"), equation ? equation.equation : ["Pick an equation to try it."]);
  byId("sine-note").hidden = state.candidate !== "sine";
  byId("pick").disabled = !equation;
  drawMinutes(byId("plot-model"), equation ? [equationLine(equation), observations()] : [observations()]);
}

function pickEquation() {
  state.choice = state.candidate;
  delete state.done.reveal;
  if (state.choice !== "sine") state.reached = 3;
  app.goTo(4, 0);
}

// ---------- Tab 5: Validate ----------

function drawValidate() {
  const equation = loaded.lesson.equations[state.choice];
  const revealed = Boolean(state.done.reveal);
  const right = state.choice === "sine";
  byId("reveal").hidden = revealed;
  byId("validate-intro").hidden = revealed;
  drawMinutes(byId("plot-validate"), [equationLine(equation, UNDER_DOTS), ...(revealed ? [otherDays()] : []), observations()]);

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

function drawDrive(container, kind, end = 60, extra = []) {
  const miles = kind === "miles";
  const value = miles ? (t) => (speed * t) / 60 : () => speed;
  drawPlot(container, {
    label: miles ? "Miles driven over time" : "Speed over time",
    x: HOUR_AXIS, y: miles ? MILES_AXIS : SPEED_AXIS, showLegend: true,
    series: [...extra, {
      kind: "line", name: miles ? "Miles driven" : "Speed", color: miles ? BLUE : VIOLET, width: 4,
      points: minutesTo(end).map((t) => [t, value(t)]),
    }],
    describeY: (v) => (miles ? `${v.toFixed(1)} miles` : `${v} miles per hour`), ...driveText,
  });
}

function twoPlots(container) {
  const top = document.createElement("div");
  const bottom = document.createElement("div");
  container.replaceChildren(top, bottom);
  return [top, bottom];
}

function drawSpeedControl() {
  document.querySelector(".speed-slider").value = speed;
  document.querySelector(".speed-value").textContent = `${speed} miles per hour`;
  drawDrive(byId("plot-drive"), "miles");
}

function drawDerivative() {
  const shown = Boolean(state.done.derivative);
  const [top, bottom] = twoPlots(byId("plot-derivative"));
  drawDrive(top, "miles");
  if (shown) drawDrive(bottom, "speed");
  byId("show-derivative").hidden = shown;
  byId("derivative-note").hidden = !shown;
}

function drawIntegral(end = state.done.integral ? 60 : 0) {
  const [top, bottom] = twoPlots(byId("plot-integral"));
  const area = minutesTo(end).map((t) => [t, speed]);
  drawDrive(top, "speed", 60, end ? [{ kind: "area", name: "Miles added up", color: BLUE, points: area }] : []);
  if (end) drawDrive(bottom, "miles", end);
  byId("show-integral").hidden = end > 0;
  byId("integral-note").hidden = !state.done.integral;
}

// ---------- Tab 7: Why calculus? ----------

// A made-up drive. t is in hours. carMiles is the exact integral of carSpeed.
const carSpeed = (t) => 180 * t - 132 * t * t + 12 * Math.sin(6 * Math.PI * t);
const carMiles = (t) => 90 * t * t - 44 * t ** 3 + (2 / Math.PI) * (1 - Math.cos(6 * Math.PI * t));
const carPoints = (value, end = 60) => minutesTo(end).map((t) => [t, value(t / 60)]);

function drawCarSpeed(container, extra = []) {
  drawPlot(container, {
    label: "Speed of a car that keeps speeding up and slowing down",
    x: HOUR_AXIS, y: SPEED_AXIS, showLegend: true,
    series: [
      ...extra,
      { kind: "line", name: "Speed equation", color: VIOLET, width: 4, points: carPoints(carSpeed) },
      { kind: "x", name: "Speed data (made up)", color: INK, points: ticksBetween(0, 60, 3).map(([t]) => [t, carSpeed(t / 60)]) },
    ],
    describeY: (v) => `${v.toFixed(0)} miles per hour`, ...driveText,
  });
}

function drawCar(end) {
  const miles = carMiles(end / 60);
  drawCarSpeed(byId("plot-car-speed"), end ? [{ kind: "area", name: "Miles added up", color: BLUE, points: carPoints(carSpeed, end) }] : []);
  byId("plot-car-miles").replaceChildren();
  if (end === null) return;
  drawPlot(byId("plot-car-miles"), {
    label: `Miles driven. After ${Math.round(end)} minutes the car has gone ${miles.toFixed(1)} miles.`,
    x: HOUR_AXIS, y: { ...MILES_AXIS, max: 60, ticks: ticksBetween(0, 60, 10) }, showLegend: true,
    series: [
      { kind: "line", name: "Miles driven (the integral)", color: BLUE, width: 4, points: end ? carPoints(carMiles, end) : [] },
      { kind: "dots", name: "Total so far", color: BLUE, size: 11, legend: false, hover: false, points: [[end, miles]] },
    ],
    notes: [{ x: end, y: miles, text: `${miles.toFixed(0)} miles`, anchor: end > 8 ? "end" : "start", dx: end > 8 ? -14 : 14 }],
    describeY: (v) => `${v.toFixed(1)} miles`, ...driveText,
  });
}

function drawIntegrateCar() {
  const done = Boolean(state.done.car);
  byId("integrate-car").hidden = done;
  byId("time-control").hidden = !done;
  byId("car-note").hidden = !done;
  const end = Number(byId("time-slider").value);
  byId("time-value").textContent = `${end} minutes`;
  drawCar(done ? end : null);
}

// ---------- Tab 8: Back to daylength ----------

function drawWave() {
  const { sine } = loaded.lesson.equations;
  const day = Number(byId("day-slider").value);
  const minutes = sine.curve[day - 1];
  const change = sine.derivativeCurve[day - 1];
  const rounded = Math.abs(change).toFixed(1);
  byId("day-value").textContent = dateText(day);
  byId("day-readout").textContent = rounded === "0.0"
    ? `Around ${dateText(day)}, the days are barely changing.`
    : `Around ${dateText(day)}, the days get ${rounded} minutes ${change > 0 ? "longer" : "shorter"} each day.`;
  showEquation(byId("sine-equation"), sine.equation);
  showEquation(byId("cosine-equation"), sine.derivativeEquation);

  const tangent = [Math.max(day - 40, 1), Math.min(day + 40, 365)].map((d) => [d, minutes + change * (d - day)]);
  const dot = (y, color) => ({ kind: "dots", name: "Your day", color, size: 8, legend: false, hover: false, points: [[day, y]] });
  drawMinutes(byId("plot-sine"), [
    equationLine(sine),
    { kind: "line", name: "How steep it is", color: INK, width: 2.5, hover: false, points: tangent },
    dot(minutes, BLUE),
  ], { height: 280, guides: [day] });
  drawChange(byId("plot-cosine"), [derivativeLine({ name: "Derivative (cosine)" }), dot(change, VIOLET)], { height: 280, guides: [day] });
}

function drawCompare(stepName) {
  const { equations, changes, minutes, landmarks: at } = loaded.lesson;
  const labels = stepName === "landmarks";
  const [top, bottom] = twoPlots(document.querySelector(`[data-step="${stepName}"] .plots-compare`));
  const rate = equations.sine.derivativeCurve;
  const note = (day, values, text, extra) => ({ x: day, y: values[day - 1], text, ...extra });

  drawMinutes(top, [equationLine(equations.sine, UNDER_DOTS), otherDays(), observations()], labels ? {
    guides: [at.longest, at.shortest, at.middleSpring, at.middleFall],
    notes: [
      note(at.longest, minutes, `Longest day: ${dateText(at.longest)}`),
      note(at.shortest, minutes, `Shortest day: ${dateText(at.shortest)}`, { anchor: "end", dx: 10, below: true }),
      note(at.middleSpring, minutes, "Middle-length day", { anchor: "end", dx: -14 }),
      note(at.middleFall, minutes, "Middle-length day", { anchor: "start", dx: 14 }),
    ],
  } : {});
  drawChange(bottom, [
    derivativeLine({ width: UNDER_DOTS }),
    { kind: "dots", name: "Real change each day", color: RED, points: pointsFor(changes) },
  ], labels ? {
    guides: [at.longest, at.shortest, at.middleSpring, at.middleFall],
    notes: [
      note(at.fastestGain, rate, "Growing fastest"),
      note(at.fastestLoss, rate, "Shrinking fastest", { below: true }),
      note(at.longest, rate, "Almost no change", { anchor: "start", dx: 12 }),
      note(at.shortest, rate, "Almost no change", { anchor: "end", dx: -12 }),
    ],
  } : {});
}

// ---------- Connecting steps to the page ----------

const drawings = {
  stopwatch: drawSun,
  observed: () => drawMinutes(byId("plot-observed"), [observations()]),
  model: drawModel,
  validate: drawValidate,
  drive: drawSpeedControl,
  derivative: drawDerivative,
  integral: () => drawIntegral(),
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
  if (name === "model" && (!state.choice || state.candidate !== state.choice)) return 'Choose an equation, then press "Pick this equation".';
  if (name === "validate" && !done.reveal) return "Press the button to test your equation.";
  if (name === "validate" && state.choice !== "sine") return "Go back and try a different equation.";
  if (name === "derivative" && !done.derivative) return 'Press "Take the derivative" to keep going.';
  if (name === "integral" && !done.integral) return 'Press "Integrate" to keep going.';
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
  document.querySelector(".speed-slider").addEventListener("input", (event) => {
    speed = Number(event.target.value);
    drawSpeedControl();
  });
  byId("show-derivative").addEventListener("click", () => finish("derivative", drawDerivative));
  byId("show-integral").addEventListener("click", () => {
    animate(2500, (p) => drawIntegral(Math.max(p * 60, 0.5)), () => finish("integral", drawIntegral));
  });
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
