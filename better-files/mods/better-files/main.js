// Better Files: a read-only file browser. One class plays three roles, each its own copy:
//   the sidebar        the tree, and the box for a prompt to an agent
//   a viewer           a file in a centre tab
//   the menu           a popup at the pointer on right-click
// shared("better-files.*") connects them. The class is built from:
//   files/reads.js        the folder tree and Git's view of it
//   files/file-icons.js   Better Icons' pictures, when it's installed
//   files/filter.js       what the filter matches, from a list of every file
//   actions/open.js       opening tabs, and handing a file to Better Changes
//   actions/outside.js    code editors, Finder
//   actions/agents.js     sending a file to an agent
//   actions/menus.js      popup menus
//   views/tree.js, filter.js, tools.js, viewer.js, context-menu.js   the drawing
//   views/git.js, recent.js   Git's extras and the Recent tab (herdr-omni)
//   views/keys.js         the tree from the keyboard
// files/model.js says what the data means; views/ui.js holds every look but the token
// colours: syntax.js colours the file view's code, and Better Changes has the same file.
import { View } from "gpui-kit";
import { InputState, ScrollHandle, TextareaState, VirtualListScrollHandle } from "gpui-base";
import { nextCommand, props, setShared, shared, spaces, window as appWindow } from "herdr";
import { everyShown, windowShown } from "./shown.js";
import { loadSettings, duration } from "./settings.js";
import { followFileIcons } from "./files/file-icons.js";
import { readMethods } from "./files/reads.js";
import { openMethods } from "./actions/open.js";
import { outsideMethods } from "./actions/outside.js";
import { agentMethods } from "./actions/agents.js";
import { menuMethods } from "./actions/menus.js";
import { treeMethods } from "./views/tree.js";
import { filterMethods } from "./views/filter.js";
import { savedDotfiles, toolMethods } from "./views/tools.js";
import { keyMethods } from "./views/keys.js";
import { viewerMethods } from "./views/viewer.js";
import { contextMenuMethods } from "./views/context-menu.js";
import { gitMethods } from "./views/git.js";
import { recentMethods } from "./views/recent.js";
import { followThemeCode } from "./theme-code.js";

const DEFAULT_SETTINGS = { refresh: { tree: "10s", file: "2s" }, editors: [], gutter: true, markdown: "preview" };
const SYNC_MS = 300;

class BetterFiles extends View {
  init(given, cx) {
    const p = props() ?? given ?? {};
    this.mode = p.mode ?? "sidebar";
    // herdr-omni: drawn like the lists beside it when it sits in Better Sidebar's Files tab.
    this.embedded = p.embedded === true;
    if (this.mode === "menu") {
      this.menuTarget = p.target;
      this.menuSpace = spaces().find((s) => s.active)?.id;
      return;
    }
    this.menuFocus = cx.focus_handle();
    // Better Tabs draws this on a file's tab.
    setShared("mod-icons", {
      ...(shared("mod-icons") ?? {}),
      "better-files": "mods/better-files/icons/file.svg",
    });
    followFileIcons(this, cx);
    if (this.mode === "viewer") return this.initViewer(p, cx);
    this.initSidebar(cx);
  }

  initViewer(p, cx) {
    followThemeCode(this, cx);
    this.viewerId = p.viewer;
    this.viewerSpace = p.space;
    this.viewerFile = p.file;
    this.gutterOn = true;
    this.markdownDefault = DEFAULT_SETTINGS.markdown;
    this.hunks = [];
    this.openHunks = new Set();
    // The preview's position, so an `#anchor` link can scroll it. A handle must be made here.
    this.previewScroll = ScrollHandle.new();
    // The rows' position, so a terminal link's line (goto) can be scrolled to; that line is marked.
    this.linesScroll = VirtualListScrollHandle.new();
    this.gotoAt = null;
    this.gotoLine = null;
    this.markLine = null;
    this.syncViewer(cx);
    cx.timer.every(SYNC_MS, (cx) => this.syncViewer(cx));
    cx.spawn(async (cx) => {
      const { settings } = await loadSettings("better-files", DEFAULT_SETTINGS);
      this.markdownDefault = settings.markdown === "code" ? "code" : "preview";
      cx.notify();
      // Folding can't change once a view is made, so turning the gutter off starts a new one.
      if (settings.gutter === false) {
        this.gutterOn = false;
        this.hunks = [];
        this.code?.release();
        this.code = null;
        this.text = undefined;
        this.readFile(cx);
      }
      // Re-reading the file and its git hunks waits while the window is off screen.
      everyShown(cx, Math.max(500, duration(settings.refresh.file, 2000)), (cx) => {
        this.readFile(cx);
        this.readHunks(cx);
      }, () => windowShown(appWindow()));
    });
  }

  initSidebar(cx) {
    this.startedAt = Date.now();
    this.saved = new Map();
    this.entries = new Map();
    this.folders = new Set();
    this.marks = {};
    this.editor = TextareaState.new({ placeholder: "What should it do with this?", rows: 3 });
    this.editor.on("change", (_e, cx) => cx.notify());
    this.filter = InputState.new({ placeholder: "Filter files" });
    this.filter.on("change", (_e, cx) => {
      // New words, new matches: the arrows start again from the top.
      this.cursor = null;
      this.ensureIndex(cx);
      cx.notify();
    });
    this.filter.on("submit", (_e, cx) => this.openFirstMatch(cx));
    this.filter.on("focus", (_e, cx) => {
      this.filterFocused = true;
      cx.notify();
    });
    this.filter.on("blur", (_e, cx) => {
      this.filterFocused = false;
      cx.notify();
    });
    this.treeScroll = ScrollHandle.new();
    this.treeFocus = cx.focus_handle();
    this.dotfiles = savedDotfiles();
    this.refresh(cx);
    this.findGitGraph(cx);
    this.findNewAgents(this.on, cx);
    this.agentsOn = this.on ?? null;
    cx.timer.every(SYNC_MS, (cx) => this.follow(cx));
    cx.spawn(async (cx) => {
      const { settings, problems } = await loadSettings("better-files", DEFAULT_SETTINGS);
      for (const problem of problems) console.warn(`better-files mod.json settings: ${problem}`);
      this.findEditors(cx, Array.isArray(settings.editors) ? settings.editors : []);
      everyShown(cx, Math.max(1000, duration(settings.refresh.tree, 10000)), (cx) => this.refresh(cx), () => windowShown(appWindow()));
    });
    cx.spawn(async (cx) => {
      // "focus" gives the tree the keyboard, for a key bound to better-files.focus.
      for (;;) {
        const command = await nextCommand();
        if (command === "refresh") this.refresh(cx);
        else if (command === "focus") this.focusTree(cx);
      }
    });
  }

  // A closing tab takes its copies of images with it, and any copy still being made when it
  // closes goes as soon as it's done. Pictures from the web stay: every tab shares them, and
  // they're downloaded again after a day.
  async close() {
    this.closed = true;
    await this.dropCopies(
      [this.imageCopy, ...(this.markdownCopies?.values() ?? [])].filter((c) => c && !c.startsWith("mods/better-files/.cache/web-")),
    );
  }

  // Keeps up with the focused pane, tabs closing, and questions left by the menu.
  follow(cx) {
    if (this.placeKey() !== this.key) {
      this.refresh(cx);
      if ((this.on ?? null) !== this.agentsOn) {
        this.agentsOn = this.on ?? null;
        this.findNewAgents(this.on, cx);
      }
    }
    this.pruneViewers();
    this.syncCompose(cx);
  }

  render() {
    if (this.mode === "menu") return this.menuView();
    if (this.mode === "viewer") return this.viewerView();
    return this.sidebarView();
  }
}

Object.assign(
  BetterFiles.prototype,
  readMethods,
  openMethods,
  outsideMethods,
  agentMethods,
  menuMethods,
  treeMethods,
  filterMethods,
  toolMethods,
  keyMethods,
  viewerMethods,
  contextMenuMethods,
  gitMethods,
  recentMethods,
);

export default BetterFiles;
