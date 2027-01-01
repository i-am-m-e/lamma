import type { DialogueLine } from '../content/types';

/** The right replies at her turn: the line itself, then any other one that works there too. */
export function repliesAt(lines: DialogueLine[], line: DialogueLine): DialogueLine[] {
  return [line, ...(line.or ?? []).flatMap((id) => lines.find((l) => l.id === id) ?? [])];
}

/**
 * The chat as it goes with these picks: one reply at each choice, and only the lines that follow from it.
 * A choice she hasn't made yet stands at its first reply, so the lines before it never change.
 */
export function chatPath(lines: DialogueLine[], picks: ReadonlySet<string>): DialogueLine[] {
  const passed = new Set<string>(); // replies at a choice that weren't picked
  const said = new Set<string>();
  return lines.filter((line) => {
    if (line.or) {
      const options = [line.id, ...line.or];
      const picked = options.find((id) => picks.has(id)) ?? line.id;
      for (const id of options) if (id !== picked) passed.add(id);
    }
    if (passed.has(line.id) || (line.after && !said.has(line.after))) return false;
    said.add(line.id);
    return true;
  });
}

/** Every way through a chat. */
export function allPaths(lines: DialogueLine[]): DialogueLine[][] {
  let picks: string[][] = [[]];
  for (const line of lines) if (line.or) picks = picks.flatMap((p) => [line.id, ...line.or!].map((id) => [...p, id]));
  return picks.map((p) => chatPath(lines, new Set(p)));
}
