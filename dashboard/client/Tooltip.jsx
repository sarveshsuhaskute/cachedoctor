import { createContext, useContext, useState } from "react";

const TooltipContext = createContext(null);

/** Holds the page's single tooltip, drawn above everything so nothing clips it. */
export function TooltipProvider({ children }) {
  const [tip, setTip] = useState(null);
  return (
    <TooltipContext.Provider value={setTip}>
      {children}
      {tip && (
        <div className="tooltip" role="tooltip" style={{ left: tip.x, top: tip.y }}>
          {tip.content}
        </div>
      )}
    </TooltipContext.Provider>
  );
}

/** Returns props that show content on hover or keyboard focus. */
export function useTooltip() {
  const setTip = useContext(TooltipContext);
  return (content) => {
    const show = (event) => {
      const box = event.currentTarget.getBoundingClientRect();
      setTip({ content, x: Math.min(box.left, window.innerWidth - 280), y: box.bottom + 6 });
    };
    const hide = () => setTip(null);
    return { onMouseEnter: show, onFocus: show, onMouseLeave: hide, onBlur: hide };
  };
}
