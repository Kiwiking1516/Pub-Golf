/** setItem that never throws. On a full quota, drop cached routes and retry once. */
export function save(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    try {
      Object.keys(localStorage)
        .filter(k => k.startsWith('pubgolf-route'))
        .forEach(k => localStorage.removeItem(k));
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }
}
