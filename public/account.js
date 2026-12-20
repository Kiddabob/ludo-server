const panel = document.querySelector("#account");
const login = document.querySelector("#googleLogin");
const label = document.querySelector("#accountName");
const logout = document.querySelector("#signOut");
const support = document.querySelector("#support");
let checking = new URLSearchParams(location.search).get("support") === "received";
let attempts = 0;
let timer;

function renderLogin() {
  if (login.hidden || !window.google?.accounts?.id) return;
  const dark = document.documentElement.dataset.theme === "dark";
  login.replaceChildren();
  google.accounts.id.renderButton(login, {
    theme: dark ? "filled_black" : "outline", shape: "pill", size: "large"
  });
}

async function refresh(method = "GET", credential) {
  try {
    const response = await fetch("/api/auth", {
      method, headers: { "Content-Type": "application/json" },
      body: credential ? JSON.stringify({ credential }) : undefined
    });
    if (!response.ok) throw new Error();
    const { name, audience, checkout, supporter, founder } = await response.json();
    clearTimeout(timer);
    if (checking && name) {
      if (supporter) {
        checking = false;
        showToast("Supporter dice unlocked in the Dice Workshop!");
      } else if (++attempts < 8) {
        timer = setTimeout(() => refresh(), 3000);
      } else {
        showToast("Payment not confirmed yet. Refresh later to check.");
      }
    }
    support.hidden = !checkout || supporter || checking;
    setSupporter(supporter, founder);
    login.hidden = Boolean(name);
    logout.hidden = !name;
    label.textContent = name ? "Signed in as " + name + (supporter ? " · Supporter dice unlocked" : "") : "";
    panel.hidden = false;
    if (name) return;
    if (!window.google?.accounts?.id) {
      await new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "https://accounts.google.com/gsi/client";
        script.onload = resolve;
        script.onerror = reject;
        document.head.append(script);
      });
    }
    google.accounts.id.initialize({
      client_id: audience,
      callback: result => refresh("POST", result.credential)
    });
    renderLogin();
    window.addEventListener("ludo-theme", renderLogin);
  } catch {
    showToast(method === "DELETE" ? "Could not sign out. Please retry." : "Google sign-in unavailable. You can still play as a guest.");
  }
}

logout.onclick = () => refresh("DELETE");
support.onclick = async () => {
  support.disabled = true;
  try {
    const response = await fetch("/api/checkout", { method: "POST" });
    if (!response.ok) throw new Error();
    location.assign((await response.json()).url);
  } catch {
    showToast("Checkout unavailable. Refresh and try again.");
  } finally { support.disabled = false; }
};
if (location.origin === "https://ludo.kiddabob.co.uk") refresh();
