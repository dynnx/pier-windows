// The web fonts arrive as print styles, so a slow connection can't hold back the first paint.
// Each one is switched on once it is here.
for (const link of document.querySelectorAll<HTMLLinkElement>("link[data-late-fonts]")) {
  const show = () => {
    link.media = "all";
  };
  if (link.sheet) show();
  else link.addEventListener("load", show, { once: true });
}

export {};
