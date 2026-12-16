import { visionFile } from "./image-compare.mjs";

export function modelFiles(dtype) {
  const vision = visionFile(dtype);
  if (!vision) throw new Error(`no vision file for ${dtype}`);
  return ["config.json", "preprocessor_config.json", vision];
}
