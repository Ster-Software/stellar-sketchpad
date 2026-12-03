---
name: sketchpad
description: How Stellar's Sketchpad extension works - sketches and diagrams as .sketch.svg files in the project, listed in its sidebar and drawn on an endless canvas in its Schets panel, sent to a chat as a picture, and tools to list, read and draw in a sketch so the user sees it appear in the panel. Use when a message starts with /sketchpad or $sketchpad, when a message carries a sketch from the panel ("Schets <name>: <image>"), or when asked to draw, sketch or diagram something (a flow, an architecture, a screen layout) or to read or change a .sketch.svg.
---

# How Sketchpad works

Sketchpad is a Stellar extension for quick sketches and diagrams in a project. Its sidebar lists the project's
sketches, newest first; a click opens one in the **Schets** panel, + starts a new one, right-click renames, opens it
in the editor or removes it. The panel is an endless canvas with the tools on top: select (V), hand (H), pen (P),
line (L), arrow (A), rectangle (R), ellipse (O), text (T) and eraser (E), with a colour and a width. A new sketch is
unsaved until the user saves it (⌘S asks a name); from then on every change is saved a moment later.

## The files

A sketch is a `.sketch.svg`: an ordinary SVG that shows anywhere (GitHub too, light and dark), with the drawing as
data inside it, so Sketchpad can edit it again. New ones go in `sketches/`; any `.sketch.svg` in the project is found.
Edit them with the tools below, not by hand: the SVG is generated from the elements.

## Elements

A sketch is a list of elements, coordinates in px (x right, y down):
- `pen`: `points` `[[x, y], …]`.
- `line`, `arrow` (head at `x2, y2`), `rect`, `ellipse`: `x1, y1, x2, y2`, two corners.
- `text`: `x, y` (top left) and `text` (`\n` for more lines).
- `image`: a picture the user pasted or dropped: `x, y, w, h` and `image` (its id). The file carries the picture;
  you can move, resize or remove one, but not add a new one.

Every element has an `id`, a `color` (`ink`, `red`, `orange`, `green`, `blue`, `purple`; ink is black or white with
the theme) and a `width` (`s`, `m`, `l`: lines 2/4/8 px, text 16/24/36 px). Unknown colours and widths get the
defaults (ink, m).

## Tools

- `sketchpad_list`: the project's sketches (`file`, `name`, `modified`), newest first.
- `sketchpad_read`: the elements of a sketch and the box around them (`bounds`). Read first when you change an
  existing sketch, to know its ids and where there is room.
- `sketchpad_draw`: adds elements to a sketch, or to a new one in `sketches/` when `file` is left out (`name` names
  it). `remove` takes ids out; `replace: true` replaces everything. It answers with the file, the ids added and the
  new bounds, and opens the sketch in the panel, where the user sees it and can undo it with ⌘Z.

For a diagram, boxes of about 160×60 with 24 px text work well; leave room around text, and draw arrows from edge to
edge of the boxes. Place additions next to the existing `bounds` rather than on top of them.

## From the panel to a chat

The panel's send button (Naar chat) puts the sketch as a PNG in an open chat or a new one. That message reads
`Schets <name>: <image path>` (`Sketch` in English), with `(bron: <file>)` when the sketch is saved: look at the
image to see what the user drew, and use the file with `sketchpad_read` / `sketchpad_draw` to work in it.

## Left to the user

Exporting (⋮ → Exporteren: PNG at 1×–4× or SVG, with a white, dotted or no background, through the save dialog),
copying as an image, renaming and removing are done from the panel and the sidebar. Saving a new unsaved sketch from
the panel is theirs too; `sketchpad_draw` without `file` makes a saved one straight away.
