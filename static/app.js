const $ = (id) => document.getElementById(id);
let username = localStorage.getItem("localchat_username") || "";
let lastMessageId = 0;
let toastTimer;

function showToast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2600);
}
function initials(name) {
  return (name || "?").trim().slice(0, 1).toUpperCase();
}
function updateProfile() {
  $("myName").textContent = username;
  $("myAvatar").textContent = initials(username);
}
function openNameModal() {
  $("nameInput").value = username;
  $("nameModal").classList.add("show");
  setTimeout(() => $("nameInput").focus(), 50);
}
function formatTime(value) {
  const date = new Date(value);
  return date.toLocaleTimeString([], {hour: "2-digit", minute: "2-digit"});
}
function addMessage(message) {
  $("emptyState")?.remove();
  const own = message.username === username;
  const item = document.createElement("article");
  item.className = `message${own ? " own" : ""}`;

  const avatar = document.createElement("div");
  avatar.className = "msg-avatar";
  avatar.textContent = initials(message.username);

  const content = document.createElement("div");
  content.className = "msg-content";
  const meta = document.createElement("div");
  meta.className = "msg-meta";
  const name = document.createElement("span");
  name.className = "msg-name";
  name.textContent = own ? "Вы" : message.username;
  const time = document.createElement("span");
  time.className = "msg-time";
  time.textContent = formatTime(message.created_at);
  meta.append(name, time);

  const bubble = document.createElement("div");
  bubble.className = "bubble";
  bubble.textContent = message.body;
  content.append(meta, bubble);
  item.append(avatar, content);
  $("messages").append(item);
  $("messages").scrollTop = $("messages").scrollHeight;
}
async function loadMessages() {
  try {
    const response = await fetch(`/api/messages?after=${lastMessageId}`);
    if (!response.ok) return;
    const messages = await response.json();
    messages.forEach(message => {
      addMessage(message);
      lastMessageId = Math.max(lastMessageId, message.id);
    });
  } catch (_) {
    showToast("Потеряно соединение с сервером");
  }
}
async function updateUsers() {
  try {
    await fetch("/api/heartbeat", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({username})
    });
    const response = await fetch("/api/users");
    if (!response.ok) return;
    const users = await response.json();
    $("userCount").textContent = users.length;
    $("userList").replaceChildren();
    if (!users.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "Пока никого нет";
      $("userList").append(empty);
      return;
    }
    users.forEach(user => {
      const row = document.createElement("div");
      row.className = "user-item";
      const avatar = document.createElement("span");
      avatar.className = "user-avatar";
      avatar.textContent = initials(user);
      const label = document.createElement("span");
      label.textContent = user === username ? `${user} (вы)` : user;
      const dot = document.createElement("i");
      dot.className = "online";
      row.append(avatar, label, dot);
      $("userList").append(row);
    });
  } catch (_) {}
}
$("nameForm").addEventListener("submit", event => {
  event.preventDefault();
  const value = $("nameInput").value.trim().replace(/\s+/g, " ");
  if (!value) return;
  username = value.slice(0, 24);
  localStorage.setItem("localchat_username", username);
  updateProfile();
  $("nameModal").classList.remove("show");
  updateUsers();
});
$("changeName").addEventListener("click", openNameModal);

$("messageForm").addEventListener("submit", async event => {
  event.preventDefault();
  const input = $("messageInput");
  const body = input.value.trim();
  if (!body) return;
  const button = document.querySelector(".send-btn");
  button.disabled = true;
  try {
    const response = await fetch("/api/messages", {
      method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({username, body})
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Не удалось отправить сообщение");
    input.value = "";
    input.style.height = "auto";
    $("charCount").textContent = "0 / 2000";
    await loadMessages();
  } catch (error) {
    showToast(error.message || "Ошибка отправки");
  } finally {
    button.disabled = false;
    input.focus();
  }
});
$("messageInput").addEventListener("input", event => {
  event.target.style.height = "auto";
  event.target.style.height = `${Math.min(event.target.scrollHeight, 130)}px`;
  $("charCount").textContent = `${event.target.value.length} / 2000`;
});
$("messageInput").addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    $("messageForm").requestSubmit();
  }
});

if (!username) openNameModal();
else updateProfile();
loadMessages();
if (username) updateUsers();
setInterval(loadMessages, 1400);
setInterval(() => { if (username) updateUsers(); }, 10000);
