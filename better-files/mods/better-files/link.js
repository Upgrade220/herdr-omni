// herdr-omni: Ctrl/Cmd-click on a file path in a terminal opens it in this viewer, in the clicked
// terminal's space, scrolled to `path:line` when the link has one. Folders, files the viewer can't
// show and other machines' files go on to Herdr's usual opener ("pass").
import { exec } from "herdr";
import { openMethods } from "./actions/open.js";
import { linkTarget, fileRoot } from "./files/link-target.js";

export async function handleLink(click) {
  const target = linkTarget(click);
  if (!target) return "pass";
  const isFile = await exec("test", ["-f", target.path]).catch(() => null);
  if (isFile?.code !== 0) return "pass";
  const dir = target.path.slice(0, target.path.lastIndexOf("/")) || "/";
  const top = await exec("git", ["-C", dir, "rev-parse", "--show-toplevel"]).catch(() => null);
  const root = fileRoot(target.path, top?.code === 0 ? top.stdout : null, click.source?.cwd);
  // The opening logic is the sidebar's; it needs no view of its own.
  const opener = { startedAt: Date.now(), ...openMethods };
  opener.openFile({ path: target.path, root, on: null }, null, { ...(target.space ? { space: target.space } : {}), line: target.line });
  return "handled";
}
