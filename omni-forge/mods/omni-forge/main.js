// omni-forge: CI for the current space's GitHub or GitLab project. A layout puts one copy per
// block, and `view` in its props picks which part: side (the default), mrs (the MR side list), full, log, send or new-mr (dialogs);
// opened bare as an overlay (the palette's New PR), new-mr-here.
import { View } from "gpui-kit";
import { props } from "herdr";
import { LogView } from "./views/log.js";
import { FullView } from "./views/full.js";
import { SideView } from "./views/side.js";
import { MrSideView } from "./views/mr-side.js";
import { SendView } from "./views/send.js";
import { NewMrView, NewMrHere } from "./views/new-mr.js";
import { viewOf } from "./views/locate.js";

const PARTS = { side: SideView, mrs: MrSideView, full: FullView, log: LogView, send: SendView, "new-mr": NewMrView, "new-mr-here": NewMrHere };

export default class OmniForge extends View {
  init(given, cx) {
    const Part = PARTS[viewOf(props())] ?? PARTS.side;
    this.part = new Part();
    this.part.init(given, cx);
  }

  render(cx) {
    return this.part.render(cx);
  }
}
