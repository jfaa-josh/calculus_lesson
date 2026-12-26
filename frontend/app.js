// Moves the student through the tabs and steps in order.

import { clearProgress, loaded, save, state } from "./state.js";
import { fetchJson, setUpLessons, showStep, stopAnimation, waitingFor } from "./lessons.js";

const byId = (id) => document.getElementById(id);
const sections = [...document.querySelectorAll("main > section")];
const steps = sections.map((section) => [...section.querySelectorAll(".step")]);
const tabList = document.querySelector(".tabs");

const tabs = sections.map((section, index) => {
  section.id = `lesson-${index + 1}`;
  section.setAttribute("role", "tabpanel");
  section.setAttribute("aria-labelledby", `tab-${index + 1}`);
  const tab = document.createElement("button");
  tab.type = "button";
  tab.id = `tab-${index + 1}`;
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-controls", section.id);
  tab.addEventListener("click", () => goTo(index, 0));
  tab.addEventListener("keydown", (event) => moveBetweenTabs(event, index));
  tabList.append(tab);
  return tab;
});

const isOpen = (index) => state.unlocked || index <= state.reached;

function moveBetweenTabs(event, index) {
  const open = tabs.map((_, i) => i).filter(isOpen);
  const at = open.indexOf(index);
  const target = {
    ArrowRight: open[(at + 1) % open.length],
    ArrowLeft: open.at(at - 1),
    Home: open[0],
    End: open.at(-1),
  }[event.key];
  if (target === undefined) return;
  event.preventDefault();
  goTo(target, 0);
  tabs[target].focus();
}

// Something this step needs from an earlier tab, if it's missing.
function missing(name) {
  const needsCity = ["model", "fit", "validate", "wave", "compare", "message", "landmarks", "thanks", "observed"];
  if (needsCity.includes(name) && !loaded.lesson) {
    return { title: "First, collect some data", button: "Go to Data collection", tab: 2, step: 2 };
  }
  if (["fit", "validate"].includes(name) && !state.choice) {
    return { title: "First, pick an equation", button: "Go to Modeling", tab: 3, step: 1 };
  }
  if (name === "validate" && !state.done.fit) {
    return { title: "First, fit your equation", button: "Go to Fit your equation", tab: 3, step: 2 };
  }
  return null;
}

export function render() {
  stopAnimation();
  const step = steps[state.tab][state.step];
  const blocked = missing(step.dataset.step);

  tabs.forEach((tab, index) => {
    const selected = index === state.tab;
    const open = isOpen(index);
    tab.textContent = `${open ? "" : "🔒 "}${index + 1}. ${sections[index].dataset.title}`;
    tab.disabled = !open;
    tab.tabIndex = selected ? 0 : -1;
    tab.setAttribute("aria-selected", String(selected));
    sections[index].hidden = !selected || Boolean(blocked);
  });
  steps.flat().forEach((other) => { other.hidden = other !== step; });

  byId("blocked").hidden = !blocked;
  if (blocked) {
    byId("blocked-title").textContent = blocked.title;
    byId("blocked-button").textContent = blocked.button;
    byId("blocked-button").onclick = () => goTo(blocked.tab, blocked.step);
  } else {
    showStep(step.dataset.step);
  }
  updateNav();
  byId("unlock").hidden = state.unlocked;
  save();
}

function updateNav() {
  const count = steps[state.tab].length;
  const lastStep = state.step === count - 1;
  const lastTab = state.tab === sections.length - 1;
  const name = steps[state.tab][state.step].dataset.step;
  const hint = missing(name) ? "" : waitingFor(name);

  byId("back").disabled = state.tab === 0 && state.step === 0;
  byId("step-count").textContent = count > 1 ? `Step ${state.step + 1} of ${count}` : "";
  byId("next").hidden = Boolean(missing(name)) || (lastStep && lastTab);
  byId("next").disabled = Boolean(hint);
  byId("next").textContent = lastStep && !lastTab
    ? `Go to the next tab: ${sections[state.tab + 1].dataset.title} →`
    : "Next →";
  byId("hint").textContent = hint ?? "";
}

export function goTo(tab, step) {
  state.tab = tab;
  state.step = step;
  state.reached = Math.max(state.reached, tab);
  render();
  const panel = byId("blocked").hidden ? steps[tab][step] : byId("blocked");
  const heading = panel.querySelector("h2");
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  window.scrollTo({ top: 0 });
}

function next() {
  if (state.step < steps[state.tab].length - 1) goTo(state.tab, state.step + 1);
  else goTo(state.tab + 1, 0);
}

function back() {
  if (state.step > 0) goTo(state.tab, state.step - 1);
  else goTo(state.tab - 1, steps[state.tab - 1].length - 1);
}

byId("next").addEventListener("click", next);
byId("back").addEventListener("click", back);
byId("unlock").addEventListener("click", () => {
  state.unlocked = true;
  render();
});
byId("restart").addEventListener("click", () => {
  if (!confirm("Start over? This clears your data and progress.")) return;
  clearProgress();
  goTo(0, 0);
});

async function start() {
  if (state.city) {
    try {
      loaded.lesson = await fetchJson(`/api/lesson?city=${encodeURIComponent(state.city)}`);
    } catch {
      loaded.lesson = null; // The page then asks the student to collect data again.
    }
  }
  state.tab = Math.min(state.tab, sections.length - 1);
  state.step = Math.min(state.step, steps[state.tab].length - 1);
  setUpLessons({ goTo, next, render, updateNav });
  render();
}

start();
