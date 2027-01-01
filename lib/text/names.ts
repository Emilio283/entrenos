export function namesOf(people: { name: string }[], locale: string, first?: string) {
  const names = people.map(person => person.name);
  if (first) names.unshift(first);
  if (names.length > 2) {
    const count = (names.length - 1).toLocaleString(locale);
    return locale.startsWith("es") ? `${names[0]} y ${count} más` : `${names[0]} and ${count} more`;
  }
  return new Intl.ListFormat(locale).format(names);
}
