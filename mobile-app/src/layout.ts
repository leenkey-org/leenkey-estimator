// What the shell tells the page about the screen, before the page draws
// (docs/APPLICATION-MOBILE.md):
// - the space the phone keeps at the bottom (home indicator, gesture bar): the
//   web view goes down to the edge of the screen, and the bars of the site
//   (tabs, composer, form actions) pad themselves with --lk-safe-bottom, so
//   their background reaches the edge as in a native application;
// - no rubber band: a page pulled past its end would drag the fixed bars of
//   the site with it, and show a margin on the sides.
// A constructed style sheet, not an attribute nor an element: the page is
// rendered by React, which compares the document with what the server sent.

/** The script run before the page: the bottom inset in CSS pixels, no overscroll. */
export function layoutScript(bottomInset: number): string {
  const bottom = Number.isFinite(bottomInset) ? Math.max(0, Math.round(bottomInset)) : 0;
  const css = `:root{--lk-safe-bottom:${bottom}px}html{overscroll-behavior:none;overflow-x:clip}`;
  return `(function(){try{var c=${JSON.stringify(css)};if("adoptedStyleSheets" in document&&typeof CSSStyleSheet==="function"){var s=new CSSStyleSheet();s.replaceSync(c);document.adoptedStyleSheets=[].concat(document.adoptedStyleSheets,[s]);}else{var d=document.documentElement;d.style.setProperty("--lk-safe-bottom",${JSON.stringify(bottom + "px")});d.style.overscrollBehavior="none";}}catch(e){}})();true;`;
}
