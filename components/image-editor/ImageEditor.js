import { useEffect, useRef } from "react";
import LeftSidebar from "./LeftSidebar";
import CanvasMain from "./CanvasMain";
import RightInspector from "./RightInspector";
import Overlays from "./Overlays";
import { createStudioEditor } from "./editorEngine";

/*
 * ImageEditor wires the static JSX layout to the imperative canvas engine.
 * The engine queries elements within `rootRef`, so it is created once on mount
 * (after the DOM exists) and torn down on unmount to remove global listeners.
 */
export default function ImageEditor() {
  const rootRef = useRef(null);

  useEffect(() => {
    if (!rootRef.current) return undefined;
    const editor = createStudioEditor(rootRef.current);
    return () => editor.destroy();
  }, []);

  return (
    <div className="studio-root" ref={rootRef}>
      <div className="app">
        <LeftSidebar />
        <CanvasMain />
        <RightInspector />
      </div>
      <Overlays />
    </div>
  );
}
