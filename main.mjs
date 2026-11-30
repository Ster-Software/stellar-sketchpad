// The Sketchpad extension: sketches as .sketch.svg files in the project, drawn in the sketch panel, listed in the
// sidebar, and sent to a chat as a picture. lib/service.mjs does the work; this wires it to Stellar.
import { commands, panels, sidebar } from 'stellar/extension';
import { PANEL, handlers, reveal, setStorage } from './lib/service.mjs';

export async function activate(context) {
  setStorage(context.storagePath);
  context.subscriptions.push(
    sidebar.handle(handlers),
    panels.handle(PANEL, handlers),
    commands.register('sketchpad.open', () => panels.open(PANEL)),
    commands.register('sketchpad.new', (args, ctx) => handlers.create({}, ctx)),
    commands.register('sketchpad.reveal', (args) => reveal(args?.path)),
  );
}

export async function deactivate() {}
