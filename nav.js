/* Thương Về: header behaviour shared by every page (menu, theme switch, link labels).
   Each page keeps its own language switch on #lang; this file follows <html lang> to relabel the header. */
(() => {
  const R = document.documentElement, nav = document.querySelector(".tvn-in");
  if (!nav) return;
  const menu = document.getElementById("menu"), theme = document.getElementById("theme");
  const vi = () => !/^en/.test(R.lang);

  const label = () => {
    const v = vi(), dark = R.dataset.theme === "dark";
    nav.querySelectorAll("[data-vi]").forEach((e) => { e.textContent = v ? e.dataset.vi : e.dataset.en; });
    if (menu) menu.setAttribute("aria-label", v ? "Mở menu" : "Menu");
    if (theme) {
      const t = dark ? (v ? "Chuyển sang giao diện sáng" : "Switch to light theme") : (v ? "Chuyển sang giao diện tối" : "Switch to dark theme");
      theme.setAttribute("aria-label", t);
      theme.title = t;
      theme.setAttribute("aria-pressed", String(dark));
    }
  };

  theme?.addEventListener("click", () => {
    const next = R.dataset.theme === "dark" ? "light" : "dark";
    R.classList.add("theming");
    R.dataset.theme = next;
    try { localStorage.setItem("tv-theme", next); } catch { /* private mode */ }
    label();
    setTimeout(() => R.classList.remove("theming"), 500);
  });

  const open = (o) => { nav.classList.toggle("open", o); menu?.setAttribute("aria-expanded", String(o)); };
  menu?.addEventListener("click", () => open(!nav.classList.contains("open")));
  nav.addEventListener("click", (e) => { if (e.target.closest("a:not(.tvn-logo)")) open(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("open")) { open(false); menu?.focus(); } });
  matchMedia("(min-width:861px)").addEventListener("change", (e) => e.matches && open(false));

  /* "Cách giúp" dropdown: click or keyboard on desktop; on phones the menu shows both links */
  const dd = nav.querySelector(".tvn-dd"), dt = dd?.querySelector(".tvn-dt");
  const ddSet = (o) => { dd?.classList.toggle("on", o); dt?.setAttribute("aria-expanded", String(o)); };
  dt?.addEventListener("click", () => { if (matchMedia("(min-width:861px)").matches) ddSet(!dd.classList.contains("on")); });
  dd?.addEventListener("click", (e) => { if (e.target.closest(".tvn-dm a")) ddSet(false); });
  document.addEventListener("click", (e) => { if (dd && !dd.contains(e.target)) ddSet(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && dd?.classList.contains("on")) { ddSet(false); dt.focus(); } });
  dd?.addEventListener("focusout", (e) => { if (!dd.contains(e.relatedTarget)) ddSet(false); });

  new MutationObserver(label).observe(R, { attributes: true, attributeFilter: ["lang"] });
  label();
})();
