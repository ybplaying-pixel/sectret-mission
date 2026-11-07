// Small, failure-tolerant wrappers around localStorage (private mode can throw).
export function loadName(): string {
  try {
    return localStorage.getItem("sm:name") ?? "";
  } catch {
    return "";
  }
}

export function saveName(name: string) {
  try {
    localStorage.setItem("sm:name", name);
  } catch {
    /* ignore */
  }
}
