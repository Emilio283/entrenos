export async function send(text: string, file?: File) {
  const data = { text, files: file ? [file] : [] };
  if (file && navigator.share && navigator.canShare?.(data)) {
    await navigator.share(data);
  } else {
    window.open("https://wa.me/?text="+encodeURIComponent(text), "_blank", "noopener,noreferrer");
  }
}
