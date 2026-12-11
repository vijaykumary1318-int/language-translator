const LANGS = {
  en:"English", te:"Telugu", hi:"Hindi", ta:"Tamil", kn:"Kannada", ml:"Malayalam",
  mr:"Marathi", bn:"Bengali", gu:"Gujarati", pa:"Punjabi", ur:"Urdu",
  es:"Spanish", fr:"French", de:"German", it:"Italian", pt:"Portuguese",
  ru:"Russian", ja:"Japanese", ko:"Korean", "zh-CN":"Chinese (Simplified)", ar:"Arabic"
};
const $ = id => document.getElementById(id);
const from = $("from"), to = $("to"), input = $("input"), output = $("output"),
      status = $("status"), btn = $("translate");

for (const [code, name] of Object.entries(LANGS)) {
  from.add(new Option(name, code));
  to.add(new Option(name, code));
}
from.value = "en";
to.value = "te";

input.addEventListener("input", () => $("count").textContent = `${input.value.length} / 500`);

async function viaGoogle(text, s, t) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${s}&tl=${t}&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Google HTTP " + res.status);
  const data = await res.json();
  return data[0].map(part => part[0]).join("");
}

async function viaMyMemory(text, s, t) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${s}|${t}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("MyMemory HTTP " + res.status);
  const data = await res.json();
  if (data.responseStatus !== 200) throw new Error(data.responseDetails || "MyMemory failed");
  return data.responseData.translatedText;
}

const panelOut = document.querySelector(".panel.out");
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
let revealToken = 0;

// Decode effect: letters shuffle, then settle one by one into the translation.
function reveal(finalText) {
  const token = ++revealToken;
  if (reduceMotion) { output.value = finalText; return; }
  const pool = [...new Set(finalText.replace(/\s/g, ""))];
  const chars = [...finalText];
  const duration = Math.min(1100, 350 + chars.length * 18);
  const start = performance.now();
  (function frame(now) {
    if (token !== revealToken) return;
    const p = Math.min(1, (now - start) / duration);
    const settled = Math.floor(p * chars.length);
    output.value = chars.map((c, i) =>
      i < settled || /\s/.test(c) ? c : pool[Math.floor(Math.random() * pool.length)]
    ).join("");
    if (p < 1) requestAnimationFrame(frame); else output.value = finalText;
  })(start);
}

async function translate() {
  const text = input.value.trim();
  if (!text) { status.textContent = "Enter some text first."; return; }
  if (from.value === to.value) { reveal(text); return; }
  btn.disabled = true;
  btn.textContent = "Translating...";
  panelOut.classList.add("loading");
  status.textContent = "";
  try {
    let result;
    try {
      result = await viaGoogle(text, from.value, to.value);
    } catch (e1) {
      console.warn("Primary failed, trying fallback:", e1);
      result = await viaMyMemory(text, from.value, to.value);
    }
    panelOut.classList.remove("loading");
    reveal(result);
  } catch (err) {
    console.error(err);
    status.textContent = "Could not translate (" + err.message + "). Check your internet and open the page via http/https, not a file.";
  } finally {
    panelOut.classList.remove("loading");
    btn.disabled = false;
    btn.textContent = "Translate";
  }
}
btn.addEventListener("click", translate);
input.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) translate(); });

$("swap").addEventListener("click", () => {
  $("swap").classList.toggle("spin");
  [from.value, to.value] = [to.value, from.value];
  [input.value, output.value] = [output.value, input.value];
  input.dispatchEvent(new Event("input"));
});

function speak(text, lang) {
  if (!text || !("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  speechSynthesis.speak(u);
}
$("speakIn").addEventListener("click", () => speak(input.value, from.value));
$("speakOut").addEventListener("click", () => speak(output.value, to.value));

$("copy").addEventListener("click", async () => {
  if (!output.value) return;
  try { await navigator.clipboard.writeText(output.value); status.textContent = "Copied to clipboard."; }
  catch { status.textContent = "Copy not supported in this browser."; }
});

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
$("mic").addEventListener("click", () => {
  if (!SR) { status.textContent = "Voice input works in Chrome or Edge."; return; }
  const rec = new SR();
  rec.lang = from.value;
  status.textContent = "Listening...";
  rec.onresult = e => { input.value = e.results[0][0].transcript; input.dispatchEvent(new Event("input")); status.textContent = ""; translate(); };
  rec.onerror = () => status.textContent = "Could not hear anything. Try again.";
  rec.start();
});
