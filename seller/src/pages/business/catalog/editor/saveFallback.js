import { hasOptionScales, stripOptionScales } from "@epicmkt/shared";

// Saves an item. If the database refuses the options (invalid_options) and they carried scale data, it is tried once more without that data:
// a database that does not have migration 0100_option_scales_sizes.sql yet cannot store it, and the seller should still be able to save.
// Any other error, and an invalid_options that is not about scales (the retry fails the same way), reaches the seller unchanged.
export async function saveWithScaleFallback(save, body) {
  try {
    return await save(body);
  } catch (error) {
    if (error?.code !== "invalid_options" || !hasOptionScales(body?.options)) throw error;
    return save({ ...body, options: stripOptionScales(body.options) });
  }
}

// Saves the page sections. A database without migration 0228_works_with_photo.sql refuses a Works with block that has a picture, and
// that would lose the delivery, notes and pictures saved in the same call. So it is tried once more without the picture.
export async function savePage(save, page) {
  try {
    await save(page);
    return { droppedPartnerImage: false };
  } catch (error) {
    if (error?.code !== "invalid_works_with" || !page?.worksWith?.partner?.image) throw error;
    const { image, ...partner } = page.worksWith.partner;
    await save({ ...page, worksWith: { ...page.worksWith, partner } });
    return { droppedPartnerImage: true };
  }
}
