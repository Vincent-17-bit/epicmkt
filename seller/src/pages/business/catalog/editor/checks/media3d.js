// The 3D problems the server finds (seller_check_item adds them as `media3d_<code>`, and the 3D section reads the bare `<code>`).
// One table of texts for both places, so the wording cannot drift.
export const MEDIA3D_TEXT = {
  view3d_missing_poster: "Add a poster picture, or this 3D view will not be shown.",
  spin_too_few_frames: "The spin needs at least 12 pictures.",
  spin_too_many_frames: "The spin has more than 72 pictures. Remove some.",
};

const bare = (code) => String(code ?? "").replace(/^media3d_/, "");
export const media3dText = (code) => MEDIA3D_TEXT[bare(code)] ?? "This 3D view needs attention.";

// issues: [{ code, scope }] with scope the option value id the 3D view belongs to (null for the whole item).
// Returns rows for the quality panel: "Colour: Black. Add a poster picture, …".
export function media3dWarnings(issues = [], options = null) {
  const names = new Map((options?.axes ?? []).flatMap((axis) => (axis.values ?? []).map((v) => [v.id, `${axis.label}: ${v.label}`])));
  return (issues ?? []).map((i) => {
    const where = i.scope ? names.get(i.scope) : null;
    const message = where ? `${where}. ${media3dText(i.code)}` : media3dText(i.code);
    return { id: `media3d-${bare(i.code)}-${i.scope ?? "item"}`, key: `media3d-${bare(i.code)}-${i.scope ?? "item"}`, label: "3D view", message, step: "media", focus: null };
  });
}
