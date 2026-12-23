import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
export async function saveFile(name: string, content: string, mimeType: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error("Paylaşım kullanılamıyor.");
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  try {
    file.write(content);
    await Sharing.shareAsync(file.uri, { mimeType });
  } finally {
    if (file.exists) file.delete();
  }
}
