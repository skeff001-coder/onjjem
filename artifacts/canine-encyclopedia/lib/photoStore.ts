import * as FileSystem from "expo-file-system/legacy";

const DIR = "pack/";

// iOS deletes temporary photo files, so copy each saved dog's photo into the
// app's permanent Documents folder and keep only a relative path.
export async function persistPhoto(uri: string, id: string): Promise<string> {
  try {
    const base = FileSystem.documentDirectory;
    if (!base) return uri;
    await FileSystem.makeDirectoryAsync(base + DIR, { intermediates: true }).catch(() => {});
    const rel = `${DIR}${id}.jpg`;
    try {
      await FileSystem.copyAsync({ from: uri, to: base + rel });
    } catch {
      // Some photo locations can be read but not copied.
      const data = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
      await FileSystem.writeAsStringAsync(base + rel, data, { encoding: FileSystem.EncodingType.Base64 });
    }
    return rel;
  } catch {
    return uri;
  }
}

export function resolvePhoto(uri: string): string {
  const base = FileSystem.documentDirectory;
  if (!base) return uri;
  if (uri.startsWith(DIR)) return base + uri;
  // iOS moves the app's folder on every update, so a full path saved by an older
  // version points nowhere even though the photo itself was moved along with it.
  const old = /\/(Documents|Library\/Caches)\/(.+)$/.exec(uri);
  if (!old) return uri;
  return (old[1] === "Documents" ? base : FileSystem.cacheDirectory ?? base) + old[2];
}

/**
 * For a dog saved with a temporary photo: copy it somewhere permanent while it
 * still exists. Returns the new path, or null if there is nothing to change.
 */
export async function rescuePhoto(uri: string, id: string): Promise<string | null> {
  if (uri.startsWith(DIR)) return null;
  try {
    const source = resolvePhoto(uri);
    const info = await FileSystem.getInfoAsync(source);
    if (!info.exists) return null;
    const saved = await persistPhoto(source, id);
    return saved.startsWith(DIR) ? saved : null;
  } catch {
    return null;
  }
}
