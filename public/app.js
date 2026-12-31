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

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = input.value.trim();
  if (!message) return;
  addMessage("user", message);
  input.value = "";
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, conversationId }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    conversationId = data.conversationId || conversationId;
    addMessage("assistant", data.reply || "I couldn't process that request.");
    if ("speechSynthesis" in window && data.reply) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(data.reply));
    }
  } catch (error) {
    addMessage("assistant", error.message || "I can't reach the JARVIS server right now.");
  }
});

document.querySelector("#clear").addEventListener("click", () => {
  conversationId = null;
  messages.replaceChildren();
  addMessage("assistant", "New conversation started. Ready when you are.");
});

const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const mic = document.querySelector("#mic");
if (SpeechRecognition) {
  const recognition = new SpeechRecognition();
  recognition.lang = "en-ZA";
  recognition.interimResults = false;
  recognition.onstart = () => { hint.textContent = "Listening..."; };
  recognition.onend = () => { hint.textContent = "Type a message or use the microphone."; };
  recognition.onresult = (event) => {
    input.value = event.results[0][0].transcript;
    form.requestSubmit();
  };
  recognition.onerror = () => { hint.textContent = "Microphone unavailable. Check browser permission."; };
  mic.addEventListener("click", () => recognition.start());
} else {
  mic.disabled = true;
  mic.title = "Speech recognition is not supported in this browser.";
}
checkHealth();
