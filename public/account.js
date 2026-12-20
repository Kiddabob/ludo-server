const panel = document.querySelector("#account");
const login = document.querySelector("#googleLogin");
const label = document.querySelector("#accountName");
const logout = document.querySelector("#signOut");

async function refresh(method = "GET", credential) {
  try {
    const response = await fetch("/api/auth", {
      method, headers: { "Content-Type": "application/json" },
      body: credential ? JSON.stringify({ credential }) : undefined
    });
    if (!response.ok) throw new Error();
    const { name, audience } = await response.json();
    login.hidden = Boolean(name);
    logout.hidden = !name;
    label.textContent = name ? "Signed in as " + name : "";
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
    google.accounts.id.renderButton(login, { theme: "outline", shape: "pill", size: "large" });
  } catch {
    showToast(method === "DELETE" ? "Could not sign out. Please retry." : "Google sign-in unavailable. You can still play as a guest.");
  }
}

logout.onclick = () => refresh("DELETE");
if (location.origin === "https://ludo.kiddabob.co.uk") refresh();
