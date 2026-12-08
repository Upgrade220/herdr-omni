// herdr-omni: Ctrl/Cmd-clicks on file paths in terminals (see link.js). Pure, so tests pass plain
// objects: which clicks the viewer takes, the folder a file belongs to, and the row a line is on.

// Files the viewer has nothing to show for: they go on to Herdr's usual opener.
const OTHER_APP = /\.(pdf|zip|gz|tgz|bz2|xz|7z|rar|tar|dmg|pkg|iso|exe|dll|so|dylib|a|o|class|jar|wasm|bin|mp3|wav|flac|ogg|m4a|mp4|mov|mkv|avi|webm|woff2?|ttf|otf|eot|sqlite|db|docx?|xlsx?|pptx?|key|numbers|pages|psd|sketch|fig)$/i;

// { path, line, space } for a local file the viewer can show, else null (pass the click on).
export function linkTarget(click) {
  const link = click?.link;
  if (link?.kind !== "file" || !link.path) return null;
  // A terminal on another machine: its files are there, and the opener knows how to reach them.
  if (click.source?.machine) return null;
  if (link.path.endsWith("/") || OTHER_APP.test(link.path)) return null;
  return { path: link.path, line: Number.isInteger(link.line) && link.line > 0 ? link.line : null, space: click.source?.space ?? null };
}

// The folder a file is shown under (the viewer runs git there): its repository's top level, else
// the clicked terminal's folder when the file is inside it, else the file's own folder.
export function fileRoot(path, gitTop, cwd) {
  const top = (gitTop ?? "").trim();
  if (top) return top;
  if (cwd && path.startsWith(`${cwd.replace(/\/$/, "")}/`)) return cwd.replace(/\/$/, "");
  return path.slice(0, path.lastIndexOf("/")) || "/";
}

// The index of the viewer row showing 1-based `line` (rows from buildRows), clamped to the last
// line; null when there are no lines.
export function rowOfLine(rows, line) {
  let last = null;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].type !== "line") continue;
    if (rows[i].number === line) return i;
    last = i;
  }
  return last;
}
