// Sandy sections: show one part of a long panel, so the part can be its own panel in + PANEL (and the whole panel's
// screen shows them side by side). The panel draws as usual; this keeps only the children of the view that belong to
// the chosen part. A part starts at a header (.grp) whose text matches; "HEAD" is everything before the first header.
//
//   SandySections.keep(document.getElementById("view"), [/^HEAD$/, /^ATTENTION/])   re-applied whenever the view redraws
(function (root) {
  function apply(view, keep) {
    let cur = "HEAD";
    [...view.children].forEach(el => {
      if (el.classList.contains("grp")) cur = el.textContent.trim().toUpperCase();
      const on = keep.some(r => r.test(cur));
      el.style.display = on ? "" : "none";
    });
    // nothing of the part drawn (a "not published yet" note, an error): show what the panel drew
    if (![...view.children].some(el => el.style.display !== "none")) [...view.children].forEach(el => el.style.display = "");
  }
  function keep(view, rules) {
    if (!view || !rules || !rules.length) return;
    let busy = false;
    const run = () => { if (busy) return; busy = true; try { apply(view, rules); } finally { busy = false; } };
    new MutationObserver(m => { if (m.some(x => x.type === "childList" && x.target === view)) run(); }).observe(view, { childList: true });
    run();
  }
  root.SandySections = { keep };
})(window);
