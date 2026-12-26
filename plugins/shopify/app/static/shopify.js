// The official Initiative app's home inside a Shopify store's admin
// (relay/shopify.py). Until an Initiative holds the store it shows the
// empty state with the connect form; after, the setup guide and the
// Initiative holding it. A store connects to one Initiative at a time, so
// the form is only offered while none holds it.
const { shop, hookDomain, publicId } = document.body.dataset;
const storeName = shop.slice(0, -".myshopify.com".length);

// The page's words, in its language (pages/<language>/home.html), with
// {name} for each value filled in.
const messages = JSON.parse(document.getElementById("messages").textContent);

function message(key, values = {}) {
  let text = messages[key];
  for (const [name, value] of Object.entries(values)) {
    text = text.replaceAll("{" + name + "}", value);
  }
  return text;
}

function show(id, shown = true) {
  document.getElementById(id).style.display = shown ? "" : "none";
}

// A button with data-details opens and closes the element it names.
for (const button of document.querySelectorAll("[data-details]")) {
  button.addEventListener("click", () => {
    const details = document.getElementById(button.dataset.details);
    const opening = details.style.display === "none";
    details.style.display = opening ? "" : "none";
    button.setAttribute("icon", opening ? "chevron-up" : "chevron-down");
  });
}

// The guide's ticks and its dismissal are this browser's, per store: the
// relay can't see what's done in Initiative.
const guideKey = "initiative-guide:" + shop;

function guideState() {
  try {
    return JSON.parse(localStorage.getItem(guideKey)) || {};
  } catch {
    return {};
  }
}

function saveGuide(changes) {
  try {
    localStorage.setItem(guideKey, JSON.stringify({ ...guideState(), ...changes }));
  } catch {
    // Storage refused: the guide still works, it just starts over next time.
  }
}

function showGuide(initiativeUrl) {
  const state = guideState();
  if (state.dismissed) return;
  const steps = [...document.querySelectorAll("#guide s-checkbox[id]")];
  const progress = () => {
    const done = 1 + steps.filter((step) => step.checked).length;
    document.getElementById("guide-progress").textContent = message("progress", {
      done,
      total: steps.length + 1,
    });
  };
  const tick = (step) => {
    step.checked = true;
    saveGuide({ [step.id]: true });
    progress();
  };
  for (const step of steps) {
    step.checked = Boolean(state[step.id]);
    step.addEventListener("change", () => {
      saveGuide({ [step.id]: step.checked });
      progress();
    });
  }
  for (const button of document.querySelectorAll("[data-step]")) {
    button.href = initiativeUrl;
    button.addEventListener("click", () => tick(document.getElementById(button.dataset.step)));
  }
  document.getElementById("guide-dismiss").addEventListener("click", () => {
    saveGuide({ dismissed: true });
    show("guide", false);
  });
  progress();
  show("guide");
}

function listHeld(initiatives) {
  const list = document.getElementById("held-list");
  initiatives.forEach(({ url }, index) => {
    const host = new URL(url).host;
    if (index > 0) list.append(document.createElement("s-divider"));
    const logo = document.createElement("s-image");
    logo.src = "/shopify/logo.svg";
    logo.alt = "";
    logo.aspectRatio = "438/471";
    const mark = document.createElement("s-box");
    mark.inlineSize = "32px";
    mark.append(logo);
    const name = document.createElement("s-heading");
    name.textContent = host;
    const state = document.createElement("s-badge");
    state.tone = "success";
    state.textContent = message("connected");
    const text = document.createElement("s-stack");
    text.gap = "small-300";
    text.alignItems = "start";
    text.append(name, state);
    // No rel on a new tab: browsers apply noopener to it, and the page's
    // Referrer-Policy (relay/app.py) sends no referrer.
    const open = document.createElement("s-button");
    open.href = url;
    open.target = "_blank";
    open.accessibilityLabel = message("openLabel", { host });
    open.textContent = message("open");
    const row = document.createElement("s-grid");
    row.gridTemplateColumns = "auto 1fr auto";
    row.gap = "base";
    row.alignItems = "center";
    row.append(mark, text, open);
    list.append(row);
  });
}

async function showHeld() {
  const status = document.getElementById("held-status");
  try {
    const token = await shopify.idToken();
    const response = await fetch("/shopify/api/held", {
      headers: { Authorization: "Bearer " + token },
    });
    if (!response.ok) throw new Error(String(response.status));
    const { initiatives } = await response.json();
    show("held-status", false);
    if (initiatives.length === 0) {
      show("start");
      return;
    }
    listHeld(initiatives);
    showGuide(initiatives[0].url);
    show("held");
  } catch {
    const banner = document.createElement("s-banner");
    banner.tone = "critical";
    banner.textContent = message("checkFailed");
    status.replaceWith(banner);
  }
}

// The address as an origin when it is one of ours (https, a bare host at
// or under hookDomain), else null. The relay forwards only to those.
function initiativeOrigin(address) {
  let url;
  try {
    url = new URL(address.includes("://") ? address : "https://" + address);
  } catch {
    return null;
  }
  const host = url.hostname;
  const bare =
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    url.pathname === "/" &&
    !url.search &&
    !url.hash;
  const ours = host === hookDomain || host.endsWith("." + hookDomain);
  return bare && ours ? url.origin : null;
}

const form = document.getElementById("connect");
const field = document.getElementById("address");

// The field's input sits in its shadow root, outside the form, so Enter
// doesn't submit the form as it would from a native input.
field.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.isComposing) form.requestSubmit();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const origin = initiativeOrigin(field.value.trim());
  if (!origin) {
    field.error = message("addressInvalid", { domain: hookDomain });
    field.focus();
    return;
  }
  field.error = "";
  const connect =
    origin +
    "/plugins/connect/" +
    encodeURIComponent(publicId) +
    "/store?settings.shop=" +
    encodeURIComponent(storeName);
  // In place of the admin, not a pop-up: Shopify's checklist rules out pop-up
  // windows for a step like this one, which ends in OAuth.
  window.open(connect, "_top");
});

showHeld();
