const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const limit = 250;

export function description(value: string) {
  let breaks = 0;
  const text = value.replace(/\r\n?|[\n\u2028\u2029]/g, () => ++breaks <= 3 ? "\n" : " ");
  let count = 0;
  for (const { index } of segments.segment(text)) {
    if (++count > limit) return text.slice(0, index);
  }
  return text;
}

export function remaining(value: string) {
  const left = limit - Array.from(segments.segment(value)).length;
  return left <= 30 ? left : undefined;
}
