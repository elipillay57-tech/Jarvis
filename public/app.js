const form = document.querySelector("#chat-form");
const input = document.querySelector("#message");
const messages = document.querySelector("#messages");
const statusText = document.querySelector("#status");
const hint = document.querySelector("#hint");
let conversationId = null;

function addMessage(role, text) {
  const item = document.createElement("div");
  item.className = "message " + role;
  const label = document.createElement("b");
  label.textContent = role === "user" ? "YOU" : "JARVIS";
  const body = document.createElement("p");
  body.textContent = text;
  item.append(label, body);
  messages.append(item);
  messages.scrollTop = messages.scrollHeight;
}

async function checkHealth() {
  try {
    const response = await fetch("/api/health");
    const data = await response.json();
    statusText.textContent = data.ok && data.database === "connected"
      ? (data.ai === "available" ? "JARVIS ONLINE • AI + D1" : "ONLINE • AI NEEDS SETUP")
      : "DATABASE NEEDS SETUP";
  } catch {
    statusText.textContent = "NOT DEPLOYED";
  }
}

const $ = (name) => document.getElementById(name);
const store = {
  get(k) { try { return localStorage.getItem(k) || ""; } catch { return ""; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
let listening = false, talking = false, running = false, busy = false, awakeUntil = 0, spoken = [];

// Voice out: favour British male voices
const male = /\b(Ryan|Thomas|George|Guy|Andrew|Brian|Christopher|Eric|William|Liam|David|Mark)\b|UK English Male/i;
function fillVoices() {
  if (!("speechSynthesis" in window)) return;
  const rank = (v) => (male.test(v.name) ? 0 : 4) + (v.lang === "en-GB" ? 0 : 2) + (/Natural/i.test(v.name) ? 0 : 1);
  const list = speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en")).sort((a, b) => rank(a) - rank(b));
  $("voice").replaceChildren(new Option("JARVIS cloud voice (British)", "cloud"), ...list.map((v) => new Option(v.name, v.name)));
  if (list.some((v) => v.name === store.get("jarvisVoice2"))) $("voice").value = store.get("jarvisVoice2");
}
let player = null, turn = 0;
function hush() {
  turn++;
  if (player) player.pause();
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  talking = false;
}
function done() { talking = false; setTimeout(hear, 300); }

// Cloud voice first; the browser voice is the backup
async function say(text) {
  hush();
  if ($("voice").value !== "cloud") return browserSay(text);
  const mine = turn;
  talking = true;
  if (running) recognition.abort();
  try {
    const response = await fetch("/api/speak", {
      method: "POST",
      headers: { "content-type": "application/json", "x-jarvis-key": $("key").value.trim() },
      body: JSON.stringify({ text }),
    });
    if (!response.ok) throw new Error("no cloud voice");
    const sound = await response.blob();
    if (mine !== turn) return;
    player = new Audio(URL.createObjectURL(sound));
    player.onended = player.onerror = done;
    await player.play();
  } catch {
    if (mine !== turn) return;
    hint.textContent = "Cloud voice unavailable, using the backup voice.";
    browserSay(text);
  }
}

function browserSay(text) {
  if (!("speechSynthesis" in window)) { done(); return; }
  speechSynthesis.cancel();
  talking = true;
  if (running) recognition.abort(); // so JARVIS doesn't hear himself
  const parts = text.match(/[^.!?\n]+[.!?]*/g) || [text];
  let left = parts.length;
  spoken = parts.map((part) => {
    const u = new SpeechSynthesisUtterance(part);
    const v = speechSynthesis.getVoices().find((x) => x.name === $("voice").value);
    if (v) { u.voice = v; u.lang = v.lang; }
    u.pitch = 0.9;
    u.onend = u.onerror = () => { if (--left === 0) { talking = false; setTimeout(hear, 300); } };
    speechSynthesis.speak(u);
    return u;
  });
}

async function send(message) {
  if (!message || busy) return;
  const key = $("key").value.trim();
  if (!key) { addMessage("assistant", "Type your password in the password box first."); return; }
  busy = true;
  addMessage("user", message);
  input.value = "";
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "x-jarvis-key": key },
      body: JSON.stringify({ message, conversationId }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error([data.error, data.detail].filter(Boolean).join(" "));
    store.set("jarvisKey", key);
    conversationId = data.conversationId || conversationId;
    addMessage("assistant", data.reply);
    say(data.reply);
  } catch (error) {
    addMessage("assistant", error.message || "I can't reach the JARVIS server right now.");
  }
  busy = false;
  hear();
}

// Voice in: the microphone button and "Hey JARVIS"
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = SpeechRecognition ? new SpeechRecognition() : null;
let once = false;
function hear() {
  if (!recognition || (!listening && !once) || talking || busy || running) return;
  try { recognition.start(); running = true; } catch {}
}
function stopListening(note) {
  listening = false; once = false; awakeUntil = 0;
  if (running) recognition.abort();
  hush();
  $("listen").textContent = "Start “Hey JARVIS”";
  hint.textContent = note || "Microphone off.";
}
if (recognition) {
  recognition.lang = "en-ZA";
  recognition.continuous = true;
  recognition.onresult = (event) => {
    const heard = event.results[event.results.length - 1][0].transcript.trim();
    hint.textContent = "Heard: " + heard;
    if (once) { once = false; recognition.stop(); send(heard); return; }
    const wake = heard.match(/\b(hey|hay|hi)[\s,]+(jarvis|jervis|travis)\b[\s,.!?]*/i);
    if (wake) {
      const rest = heard.slice(wake.index + wake[0].length);
      if (rest) send(rest);
      else { awakeUntil = Date.now() + 10000; say("Yes, sir?"); }
    } else if (Date.now() < awakeUntil) { awakeUntil = 0; send(heard); }
  };
  recognition.onerror = (event) => {
    if (event.error !== "no-speech" && event.error !== "aborted") stopListening("Microphone problem: " + event.error);
  };
  recognition.onend = () => { running = false; setTimeout(hear, 300); };
  $("mic").addEventListener("click", () => { once = true; hint.textContent = "Listening..."; hear(); });
  $("listen").addEventListener("click", () => {
    if (listening) { stopListening(); return; }
    listening = true;
    $("listen").textContent = "Stop listening";
    hint.textContent = "Listening for “Hey JARVIS”";
    hear();
  });
} else {
  $("mic").disabled = true;
  $("listen").disabled = true;
  hint.textContent = "This browser can't listen. Try Edge or Chrome.";
}

form.addEventListener("submit", (event) => { event.preventDefault(); send(input.value.trim()); });
$("clear").addEventListener("click", () => {
  conversationId = null;
  messages.replaceChildren();
  addMessage("assistant", "New conversation started. Ready when you are.");
});
$("forget").addEventListener("click", () => {
  try { localStorage.removeItem("jarvisKey"); } catch {}
  $("key").value = "";
});
$("key").value = store.get("jarvisKey");
$("voice").addEventListener("change", () => { store.set("jarvisVoice2", $("voice").value); say("Good day. JARVIS at your service."); });
if ("speechSynthesis" in window) speechSynthesis.onvoiceschanged = fillVoices;
fillVoices();
checkHealth();
