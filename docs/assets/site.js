/* The home page: the search box. */
const words = AnnaGram;
const form = document.getElementById("clues");
const said = document.getElementById("said");
document.getElementById("version").textContent = words.version;

function search() {
  const clues = {};
  for (const [name, value] of new FormData(form)) if (value.trim()) clues[name] = value.trim();
  if (Object.keys(clues).length === 1) clues.pattern = "?r?n?"; // only the order is set: show the first example
  document.getElementById("call").firstElementChild.textContent = `words.find(${JSON.stringify(clues)
    .replace(/"(\w+)":/g, " $1: ")
    .replace("}", " }")})`;
  const found = words.find(clues).filter((word) => !words.isRude(word));
  said.textContent =
    found.length === 1
      ? "1 word fits."
      : `${found.length.toLocaleString("en")} words fit${found.length > 40 ? ". The first 40:" : "."}`;
  document
    .getElementById("found")
    .replaceChildren(
      ...found.slice(0, 40).map((word) => Object.assign(document.createElement("li"), { textContent: word })),
    );
}

form.addEventListener("submit", (e) => e.preventDefault());
Promise.all([words.load("enable"), words.load("common")]).then(
  () => {
    form.addEventListener("input", search);
    search();
  },
  () => (said.textContent = "The word lists couldn't be loaded."),
);
