export function canAttach(text: string, file: File) {
  return typeof navigator.share === "function" && !!navigator.canShare?.({ text, files: [file] });
}

export async function send(text: string, file?: File) {
  if (file && canAttach(text, file)) {
    await navigator.share({ text, files: [file] });
  } else {
    window.open("https://wa.me/?text="+encodeURIComponent(text), "_blank", "noopener,noreferrer");
  }
}
