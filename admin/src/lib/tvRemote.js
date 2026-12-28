// On a TV the only controls are the remote's arrow keys, so there they move between buttons and links.
// Nothing changes on any other device.
const TV = /smart-?tv|tizen|web0s|webos|hbbtv|bravia|googletv|crkey|\baft[a-z]+\b/i;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary';
const TYPING = 'textarea, select, input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])';
const STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const middle = (box) => [box.left + box.width / 2, box.top + box.height / 2];

/** The nearest element in the arrow's direction; things in line with where you are come first. */
export function nearest(from, candidates, [dx, dy]) {
  const [x, y] = middle(from);
  let best = null;
  let bestScore = Infinity;
  for (const { element, box } of candidates) {
    const [cx, cy] = middle(box);
    const ahead = (cx - x) * dx + (cy - y) * dy;
    if (ahead <= 1) continue;
    const aside = Math.abs((cx - x) * dy) + Math.abs((cy - y) * dx);
    const score = ahead + aside * 3;
    if (score < bestScore) [best, bestScore] = [element, score];
  }
  return best;
}

export function startTvRemote(userAgent = navigator.userAgent, target = window) {
  if (!TV.test(userAgent)) return;
  target.addEventListener("keydown", (event) => {
    const step = STEPS[event.key];
    const current = document.activeElement;
    if (!step || event.defaultPrevented || current?.matches?.(TYPING)) return; // arrows belong to the field being filled in
    const scope = current?.closest('[role="dialog"]') ?? document;
    const candidates = [...scope.querySelectorAll(FOCUSABLE)]
      .filter((element) => element !== current && element.getClientRects().length)
      .map((element) => ({ element, box: element.getBoundingClientRect() }));
    const next = !current || current === document.body ? candidates[0]?.element : nearest(current.getBoundingClientRect(), candidates, step);
    if (!next) return; // nothing that way: the page scrolls as usual
    event.preventDefault();
    next.focus();
  });
}
