const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function limitLine(line: string) {
  let count = 0;
  for (const { index } of graphemes.segment(line)) {
    if (++count > 280) return line.slice(0, index);
  }
  return line;
}

export function limitName(name: string) {
  if (name.length <= 40) return name;
  return name.slice(0, graphemes.segment(name).containing(40)!.index);
}

export function initial(word: string) {
  return graphemes.segment(word).containing(0)?.segment ?? "";
}
