/** Accept common GitHub repository/clone links; return only an owner/repo path. */
export function normalizeGithubRepo(input: string): string | null {
  let path = input.trim();
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      if (
        !["github.com", "www.github.com"].includes(url.hostname.toLowerCase()) ||
        url.username ||
        url.password ||
        url.port
      )
        return null;
      path = url.pathname.replace(/^\//, "");
    } catch {
      return null;
    }
  } else if (path.startsWith("git@github.com:")) {
    path = path.slice("git@github.com:".length);
  }
  path = path.replace(/\/$/, "").replace(/\.git$/i, "");
  if (!/^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(path)) return null;
  const repo = path.split("/")[1];
  return repo === "." || repo === ".." ? null : path;
}
