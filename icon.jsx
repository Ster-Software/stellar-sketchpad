// The Sketchpad extension's icon in the activity bar: its logo (icon.png, the same as in the extension list). Stellar
// serves the extension's own files, so the logo is the file next to this one.

const LOGO = new URL('./icon.png', import.meta.url).href;

export default function SketchpadIcon() {
  return <img src={LOGO} alt="" draggable={false} className="size-5 rounded-[5px] object-cover" />;
}
