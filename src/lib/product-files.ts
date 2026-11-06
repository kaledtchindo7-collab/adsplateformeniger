export const MAX_DIGITAL_FILE_BYTES = 100 * 1024 * 1024;
export function validateDigitalFile(file: { size: number; name: string }) {
  if (file.size <= 0) return "Le fichier est vide";
  if (file.size > MAX_DIGITAL_FILE_BYTES) return "Fichier trop volumineux (maximum 100 Mo)";
  if (!/\.(pdf|epub|zip|mp3|mp4|docx?|xlsx?|pptx?|txt)$/i.test(file.name)) return "Format accepté : PDF, EPUB, ZIP, audio, vidéo ou document Office";
  return null;
}