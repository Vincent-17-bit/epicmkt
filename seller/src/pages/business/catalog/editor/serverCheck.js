import { errorText } from "../../../../lib/errors.js";
import { MEDIA3D_ISSUE_TEXT, MEDIA3D_PREFIX } from "../../../../lib/issueText.js";

// What seller_check_item sends back, turned into rows the editor can show and jump from.
//   { ok, issues: [{ code, key?, label?, level?, message?, scope? }], spec?: { blockers, warnings, score, canPublish, grandfathered } }
// - spec_*       a required row is missing or invalid: it blocks publishing (the server's own words, jump to the row)
// - media3d_*    a 3D view will not show: a warning, jump to the 3D pictures
// - any other    something a save would refuse (a code errorText knows): a blocker, jump to the first step
// The same shape comes from the live and the mock api, so the editor never reads either one differently.
const row = (i, step, focus, message) => ({ id: `${i.code}${i.scope ? `:${i.scope}` : ""}${i.key ? `:${i.key}` : ""}`, code: i.code, key: i.key ?? null, label: i.label ?? null, level: i.level ?? null, message, step, focus });

export function readVerdict(res) {
  const out = { ok: Boolean(res?.ok), blockers: [], warnings: [], score: res?.spec?.score ?? null, grandfathered: Boolean(res?.spec?.grandfathered), asked: Boolean(res?.spec) };
  for (const i of res?.issues ?? []) {
    const code = String(i?.code ?? "");
    if (!code) continue;
    if (code.startsWith("spec_")) out.blockers.push(row(i, "basics", `row-${i.key}`, i.message ?? i.label ?? "A required detail is missing"));
    else if (code.startsWith(MEDIA3D_PREFIX)) {
      const text = MEDIA3D_ISSUE_TEXT[code.slice(MEDIA3D_PREFIX.length)];
      if (text) out.warnings.push(row(i, "media", "media3d", text));
    } else out.blockers.push(row(i, "basics", null, errorText({ code })));
  }
  return out;
}

// One line for the notice under the Publish button: the first few reasons, in the server's words.
export const verdictText = (v) => {
  const lines = v.blockers.map((b) => b.message).filter(Boolean);
  return lines.length ? `Not published. ${lines.slice(0, 3).join(". ")}${lines.length > 3 ? `. And ${lines.length - 3} more` : ""}.` : "";
};
