/** يحوّل نمط glob بسيط إلى تعبير نمطي. يدعم ** و * و ?. */
export function globToRegExp(glob: string): RegExp {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") {
        i++;
        if (glob[i + 1] === "/") i++;
        re += ".*";
      } else {
        re += "[^/]*";
      }
    } else if (c === "?") {
      re += "[^/]";
    } else if ("/.+^${}()|[]\\".includes(c)) {
      re += "\\" + c;
    } else {
      re += c;
    }
  }
  return new RegExp("^" + re + "$");
}

export class ExcludeMatcher {
  private readonly patterns: { full: RegExp; base: RegExp | null }[];

  constructor(globs: string[]) {
    this.patterns = globs.map((g) => ({
      full: globToRegExp(g),
      base: g.includes("/") ? null : globToRegExp(g),
    }));
  }

  /** relPath يستخدم "/" كفاصل. */
  matches(relPath: string): boolean {
    const base = relPath.split("/").pop() ?? relPath;
    return this.patterns.some((p) => p.full.test(relPath) || (p.base?.test(base) ?? false));
  }
}
