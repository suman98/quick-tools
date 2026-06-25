/* Floating overlays: before/after compare modal, command palette, toast stack. */
export default function Overlays() {
  return (
    <>
      <div className="modal-backdrop" id="compareModal">
        <div className="modal">
          <div className="row between">
            <h2 style={{ margin: 0, fontSize: 14 }}>Before / After</h2>
            <button className="btn small" id="closeCompare">Close</button>
          </div>
          <div className="compare-stage" id="compareStage">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img id="compareBefore" className="compare-before" alt="Before" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img id="compareAfter" className="compare-after" alt="After" />
            <div className="compare-handle" id="compareHandle"></div>
            <div className="compare-label before">BEFORE</div>
            <div className="compare-label after">AFTER</div>
          </div>
        </div>
      </div>

      <div className="cmd-palette" id="cmdPalette">
        <input type="text" id="cmdInput" placeholder="Type a command..." autoComplete="off" />
        <div className="cmd-list" id="cmdList"></div>
      </div>

      <div className="toast-stack" id="toastStack"></div>
    </>
  );
}
