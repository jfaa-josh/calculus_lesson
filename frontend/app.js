const tabs = [...document.querySelectorAll('[role="tab"]')];

function showLesson(tab) {
  for (const other of tabs) {
    const selected = other === tab;
    other.setAttribute("aria-selected", String(selected));
    other.tabIndex = selected ? 0 : -1;
    document.getElementById(other.getAttribute("aria-controls")).hidden = !selected;
  }
}

function selectTab(tab) {
  showLesson(tab);
  // Remember the lesson in the address so a refresh stays on it.
  history.replaceState(null, "", "#" + tab.getAttribute("aria-controls"));
}

function showLessonFromAddress() {
  const id = location.hash.slice(1);
  showLesson(tabs.find((tab) => tab.getAttribute("aria-controls") === id) ?? tabs[0]);
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => selectTab(tab));
  tab.addEventListener("keydown", (event) => {
    const target = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    selectTab(tabs[target]);
    tabs[target].focus();
  });
});

window.addEventListener("hashchange", showLessonFromAddress);
showLessonFromAddress();
