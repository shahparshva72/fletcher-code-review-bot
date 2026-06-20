/**
 * Minimal glob matcher supporting `*`, `**`, and `?`.
 * Enough for `.fletcher.yml` include/exclude path patterns; avoids a dependency.
 */
function globToRegExp(pattern: string): RegExp {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i]!;
    if (char === "*") {
      if (pattern[i + 1] === "*") {
        // `**` matches across path separators.
        out += ".*";
        i++;
        // Consume a trailing slash after `**/` so `**/x` also matches `x`.
        if (pattern[i + 1] === "/") i++;
      } else {
        // `*` matches within a single path segment.
        out += "[^/]*";
      }
    } else if (char === "?") {
      out += "[^/]";
    } else if ("\\^$.|+()[]{}".includes(char)) {
      out += `\\${char}`;
    } else {
      out += char;
    }
  }
  return new RegExp(`^${out}$`);
}

const cache = new Map<string, RegExp>();

function compile(pattern: string): RegExp {
  let re = cache.get(pattern);
  if (!re) {
    re = globToRegExp(pattern);
    cache.set(pattern, re);
  }
  return re;
}

export function matchesAny(filePath: string, patterns: string[]): boolean {
  return patterns.some((p) => compile(p).test(filePath));
}
