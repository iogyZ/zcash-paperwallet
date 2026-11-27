import React from "react";

// The fold, from the side, in motion: the middle panel goes back, then the
// last one folds over the phrase, which ends up between two layers. The
// movement is in the stylesheet; with reduced motion it shows the folded
// paper, still.
function FoldAnimation({ label }) {
  return (
    <div className="foldanim">
      <svg viewBox="0 6 128 30" role="img" aria-label={label}>
        <g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M34 16H64" />
          <path className="f-h1" d="M64 16A3 3 0 0 1 64 22" />
          <g className="f-bc">
            <path d="M64 16H94" />
            <path className="f-secret" d="M68 13.4H90" strokeWidth="2.2" />
            <g className="f-c">
              <path d="M94 16H124" />
            </g>
          </g>
          <path className="f-h2" d="M34 22A3 3 0 0 0 34 28" />
        </g>
      </svg>
    </div>
  );
}

export default FoldAnimation;
