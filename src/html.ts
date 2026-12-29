const MAX_TAG_LENGTH = 3_000;
const MAX_TAGS = 20_000;

/**
 * Lists the opening tags of one element. Pages are untrusted and can be large,
 * so this walks forward once instead of letting a pattern search for each ">".
 */
export function tagsOf(html: string, name: string): string[] {
  const found: string[] = [];
  const opening = new RegExp(`<${name}(?=[\\s/>])`, "gi");
  let end = -1;
  for (let m = opening.exec(html); m && found.length < MAX_TAGS; m = opening.exec(html)) {
    if (end < m.index) end = html.indexOf(">", m.index);
    if (end === -1) break;
    if (end - m.index <= MAX_TAG_LENGTH) found.push(html.slice(m.index, end + 1));
  }
  return found;
}

/** Reads one quoted attribute of a tag returned by tagsOf. */
export function attributeOf(tag: string, name: string): string | undefined {
  const pattern = /\s([a-z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
  for (const m of tag.matchAll(pattern)) {
    if (m[1].toLowerCase() === name) return (m[2] ?? m[3]).trim();
  }
  return undefined;
}
