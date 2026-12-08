// link-target.js: which terminal Ctrl/Cmd-clicks better-files takes, and where a line sits in the viewer.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const src = fs.readFileSync(path.join(__dirname, "../mods/better-files/files/link-target.js"), "utf8").replace(/^export /gm, "");
const L = new Function(`${src}\nreturn { linkTarget, rowOfLine, fileRoot };`)();

const file = (p, extra = {}) => ({ link: { kind: "file", raw: p, path: p, ...extra }, source: { terminal: "t1", machine: null, cwd: "/w/app", space: "s1" } });

test("linkTarget: a local file, with its line when the click had one", () => {
  assert.deepEqual(L.linkTarget(file("/w/app/src/main.ts", { line: 42, column: 3 })), { path: "/w/app/src/main.ts", line: 42, space: "s1" });
  assert.deepEqual(L.linkTarget(file("/w/app/README.md")), { path: "/w/app/README.md", line: null, space: "s1" });
  assert.deepEqual(L.linkTarget(file("/w/app/logo.png")), { path: "/w/app/logo.png", line: null, space: "s1" }, "images show too");
});

test("linkTarget: passes on URLs, remote or unresolved paths, folders and files it can't show", () => {
  assert.equal(L.linkTarget({ link: { kind: "url", raw: "https://x.test", url: "https://x.test" }, source: {} }), null);
  assert.equal(L.linkTarget(file(null)), null, "remote or unresolved");
  assert.equal(L.linkTarget({ ...file("/w/app/a.ts"), source: { machine: "vps", space: "s1" } }), null, "another machine's terminal");
  assert.equal(L.linkTarget(file("/w/app/src/")), null, "a folder");
  for (const p of ["/w/a.pdf", "/w/a.zip", "/w/a.tar.gz", "/w/a.dmg", "/w/a.mp4", "/w/a.woff2", "/w/a.sqlite", "/w/a.DOCX"]) assert.equal(L.linkTarget(file(p)), null, p);
});

test("rowOfLine: the row showing a line, past removed and old rows; clamped to the file", () => {
  const rows = [
    { key: "removed-0", type: "removed" },
    { key: "line-0", type: "line", number: 1 },
    { key: "old-1", type: "old", number: 1 },
    { key: "line-1", type: "line", number: 2 },
    { key: "line-2", type: "line", number: 3 },
  ];
  assert.equal(L.rowOfLine(rows, 2), 3);
  assert.equal(L.rowOfLine(rows, 1), 1);
  assert.equal(L.rowOfLine(rows, 99), 4, "past the end: the last line");
  assert.equal(L.rowOfLine([], 5), null);
});

test("fileRoot: the git top level when there is one, else the terminal's folder when the file is in it, else its folder", () => {
  assert.equal(L.fileRoot("/w/app/src/a.ts", "/w/app\n", "/w"), "/w/app");
  assert.equal(L.fileRoot("/w/app/src/a.ts", null, "/w/app"), "/w/app");
  assert.equal(L.fileRoot("/tmp/x/a.ts", null, "/w/app"), "/tmp/x");
});
