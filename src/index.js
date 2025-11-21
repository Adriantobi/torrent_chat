import { TorrentBroker } from "./torrent.js";

const broker = new TorrentBroker();
await broker.connect();
const peer = broker.rtc_client;

let seeder;
let furrow;
let usr_name;

const connectBtn = document.getElementById("connectBtn");
const usernameEl = document.getElementById("username");
const chatArea = document.getElementById("chatArea");

const messagesEl = document.getElementById("messages");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");

const typingEl = document.getElementById("typing");
const onlineUsersEl = document.getElementById("onlineUsers");

let typingTimeout;
const onlineUsers = new Set();

/* -----------------------------
   UI HELPERS
----------------------------- */

function addMessage(text, from = null, me = false) {
  const div = document.createElement("div");

  if (from === "SYSTEM") {
    div.className = "msg system";
    div.textContent = text;
  } else {
    div.className = "msg " + (me ? "me" : "other");

    const contentDiv = document.createElement("div");
    contentDiv.className = "msg-content";
    contentDiv.style.cssText = "display: flex; flex-direction: column; gap: 2px;"

    const stamp = new Date().toLocaleTimeString();
    const messageText = from ? `${from}: ${text}` : text;

    contentDiv.innerHTML = `<span>${messageText}</span> <span class="timestamp">${stamp}</span>`;
    div.appendChild(contentDiv);
  }

  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function updateOnlineUsers() {
  onlineUsersEl.innerHTML = `<b>Online:</b> ${Array.from(onlineUsers).join(", ") || "(none)"}`;
}

/* -----------------------------
   TYPING INDICATOR
----------------------------- */
function sendTyping() {
  seeder.send({ typing: true, user: usr_name }, furrow);
}

messageInput.addEventListener("input", () => {
  sendTyping();

  clearTimeout(typingTimeout);
  typingTimeout = setTimeout(() => {
    seeder.send({ typing: false, user: usr_name }, furrow);
  }, 1200);
});

/* -----------------------------
   CONNECT
----------------------------- */

connectBtn.onclick = async () => {
  const name = usernameEl.value.trim();
  if (!name) return alert("Enter a username");

  usr_name = name;

  // Seed and create a furrow
  seeder = broker.seeder("seeder");
  furrow = seeder.furrow("furrow_1", { auto_plant: true });
  furrow.bind(name);

  // Subscribe to incoming messages
  furrow.plant((msg) => {
    const from = msg.peer_id || "unknown";
    const body = msg.message?.body;

    // Typing events
    if (typeof body === "object" && body?.typing !== undefined) {
      if (body.typing && body.user !== usr_name) {
        typingEl.textContent = `${body.user} is typing...`;
      } else {
        typingEl.textContent = "";
      }
      return;
    }

    // User presence message
    if (body?.__join) {
      onlineUsers.add(body.user);
      updateOnlineUsers();
      addMessage(`${body.user} joined`, "SYSTEM");
      return;
    }

    if (body?.__leave) {
      onlineUsers.delete(body.user);
      updateOnlineUsers();
      addMessage(`${body.user} left`, "SYSTEM");
      return;
    }

    // Normal message
    addMessage(body, from, false);
  });

  // Announce presence
  setTimeout(() => {
    seeder.send({ __join: true, user: usr_name }, furrow);
  }, 300);

  usernameEl.disabled = true;
  connectBtn.disabled = true;

  chatArea.style.display = "contents";
  messageInput.disabled = false;
  sendBtn.disabled = false;

  addMessage(`Connected as ${usr_name}`, "SYSTEM");
};

/* -----------------------------
   SEND MESSAGE
----------------------------- */

sendBtn.onclick = () => {
  const text = messageInput.value.trim();
  if (!text) return;

  seeder.send(text, furrow);

  addMessage(text, usr_name, true);

  messageInput.value = "";
};

/* -----------------------------
   ENTER TO SEND
----------------------------- */
messageInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") sendBtn.click();
});

/* -----------------------------
   BROADCAST LEAVE ON CLOSE
----------------------------- */
window.addEventListener("beforeunload", () => {
  if (seeder && furrow) seeder.send({ __leave: true, user: usr_name }, furrow);
});
