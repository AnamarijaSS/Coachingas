(function () {
  "use strict";

  /* FAQ accordion. Delegated, because the markup is prerendered rather than
     built here, so there are no per-button closures to hang listeners on. */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest(".faq-question");
    if (!btn) return;
    var open = btn.getAttribute("aria-expanded") === "true";
    btn.setAttribute("aria-expanded", String(!open));
    var glyph = btn.querySelector(".glyph");
    if (glyph) glyph.textContent = open ? "+" : "–";
    var answer = document.getElementById(btn.getAttribute("aria-controls"));
    if (answer) {
      if (open) answer.setAttribute("hidden", "hidden");
      else answer.removeAttribute("hidden");
    }
  });

  /* Mobile navigation */
  var toggle = document.getElementById("navToggle");
  var glyph = document.getElementById("navToggleGlyph");
  var menu = document.getElementById("navMobile");

  if (toggle && glyph && menu) {
    toggle.addEventListener("click", function () {
      var open = toggle.getAttribute("aria-expanded") === "true";
      toggle.setAttribute("aria-expanded", String(!open));
      glyph.textContent = open ? "☰" : "✕";
      if (open) menu.setAttribute("hidden", "hidden");
      else menu.removeAttribute("hidden");
    });

    menu.addEventListener("click", function (e) {
      if (e.target.tagName !== "A") return;
      toggle.setAttribute("aria-expanded", "false");
      glyph.textContent = "☰";
      menu.setAttribute("hidden", "hidden");
    });
  }

  /* Reveal on scroll. The CSS that hides these is gated behind html.js, so if
     this never runs the content simply stays visible. */
  var items = document.querySelectorAll(".reveal");
  var i;

  if (!("IntersectionObserver" in window)) {
    for (i = 0; i < items.length; i++) items[i].classList.add("is-visible");
    return;
  }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-visible");
      io.unobserve(entry.target);
    });
  }, { threshold: 0.12 });

  for (i = 0; i < items.length; i++) io.observe(items[i]);
})();
