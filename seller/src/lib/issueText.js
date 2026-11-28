// Words for the issue codes seller_check_item sends back beside the spec blockers. One place, so the 3D step and the quality panel
// say the same thing. A code with no entry here is shown by errorText (or, failing that, is not shown as an issue at all).

export const MEDIA3D_ISSUE_TEXT = {
  view3d_missing_poster: "Add a poster picture, or this 3D view will not be shown.",
  spin_too_few_frames: "The spin needs at least 12 pictures.",
  spin_too_many_frames: "The spin has more than 72 pictures. Remove some.",
};

// seller_check_item prefixes what item_check_media3d found with "media3d_".
export const MEDIA3D_PREFIX = "media3d_";
