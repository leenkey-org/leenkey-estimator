import { Directory, File, Paths } from "expo-file-system";
import * as Linking from "expo-linking";
import * as Sharing from "expo-sharing";

// A file the site gives to download (an invoice, the PDF of an offer, a
// calendar file), on iOS: its web view does not save files. The file is
// fetched with the cookies of the session (shared with the web view), then
// handed to the phone (the share sheet: save to Files, print, open in
// another application). If that fails, the address is opened by the phone
// rather than left without an answer. Android: the web view hands downloads
// to the download manager of the phone by itself.

export async function downloadAndShare(url: string): Promise<void> {
  try {
    const folder = new Directory(Paths.cache, "downloads");
    if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
    const file = await File.downloadFileAsync(url, folder, { idempotent: true });
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri);
      return;
    }
    await Linking.openURL(url);
  } catch (error) {
    console.warn("[download] handed to the phone", error);
    try {
      await Linking.openURL(url);
    } catch {
      // Nothing can open it: nothing more to do.
    }
  }
}
