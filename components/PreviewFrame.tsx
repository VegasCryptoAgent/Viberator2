import React, { useEffect, useRef } from 'react';

interface PreviewFrameProps {
  code: string;
  refreshTrigger: number;
  isInspecting?: boolean;
}

// Minimal vanilla JS inspector that we inject into the iframe
const INSPECTOR_SCRIPT = `
<style>
  #vibebrater-inspector-overlay {
    position: fixed;
    z-index: 999999;
    pointer-events: none;
    border: 2px solid #6366f1;
    background: rgba(99, 102, 241, 0.1);
    transition: all 0.05s;
    display: none;
    box-sizing: border-box;
  }
  #vibebrater-inspector-label {
    position: fixed;
    z-index: 1000000;
    pointer-events: none;
    background: #1e1b4b;
    color: #e0e7ff;
    padding: 4px 8px;
    border-radius: 4px;
    font-family: monospace;
    font-size: 11px;
    line-height: 1.4;
    max-width: 300px;
    word-wrap: break-word;
    display: none;
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    white-space: pre-wrap;
  }
  #vibebrater-inspector-label .tag {
    color: #818cf8;
    font-weight: bold;
  }
  #vibebrater-inspector-label .cls {
    color: #c7d2fe;
  }
  #vibebrater-selection-overlay {
    position: fixed;
    z-index: 999998;
    pointer-events: none;
    border: 2px solid #10b981; /* Emerald 500 */
    background: rgba(16, 185, 129, 0.1);
    display: none;
    box-sizing: border-box;
    transition: all 0.2s;
  }
</style>
<div id="vibebrater-inspector-overlay"></div>
<div id="vibebrater-inspector-label"></div>
<div id="vibebrater-selection-overlay"></div>
<script>
  (function() {
    let active = false;
    let selectedElement = null;
    const overlay = document.getElementById('vibebrater-inspector-overlay');
    const label = document.getElementById('vibebrater-inspector-label');
    const selectionOverlay = document.getElementById('vibebrater-selection-overlay');

    window.addEventListener('message', (event) => {
      if (event.data.type === 'TOGGLE_INSPECTOR') {
        active = event.data.value;
        if (!active) {
          overlay.style.display = 'none';
          label.style.display = 'none';
        }
      }
    });

    // Helper to generate unique CSS selector
    function getCssPath(el) {
      if (!(el instanceof Element)) return;
      var path = [];
      while (el.nodeType === Node.ELEMENT_NODE) {
        var selector = el.nodeName.toLowerCase();
        if (el.id) {
          selector += '#' + el.id;
          path.unshift(selector);
          break;
        } else {
          var sib = el, nth = 1;
          while (sib = sib.previousElementSibling) {
            if (sib.nodeName.toLowerCase() == selector)
               nth++;
          }
          if (nth != 1)
            selector += ":nth-of-type("+nth+")";
        }
        path.unshift(selector);
        el = el.parentNode;
      }
      return path.join(" > ");
    }

    document.addEventListener('mouseover', (e) => {
      if (!active) return;
      e.stopPropagation();
      
      const target = e.target;
      // Ignore the inspector elements themselves and body/html
      if (target === overlay || target === label || target === selectionOverlay || target.tagName === 'BODY' || target.tagName === 'HTML') {
        overlay.style.display = 'none';
        label.style.display = 'none';
        return;
      }

      const rect = target.getBoundingClientRect();
      
      overlay.style.display = 'block';
      overlay.style.top = rect.top + 'px';
      overlay.style.left = rect.left + 'px';
      overlay.style.width = rect.width + 'px';
      overlay.style.height = rect.height + 'px';

      label.style.display = 'block';
      // Position label above element if possible, otherwise below
      const labelTop = rect.top - 30;
      label.style.top = (labelTop < 0 ? rect.bottom + 5 : labelTop) + 'px';
      label.style.left = Math.max(0, rect.left) + 'px';
      
      // Format output
      const tagName = target.tagName.toLowerCase();
      const classList = Array.from(target.classList).join('.');
      
      label.innerHTML = '<span class="tag">' + tagName + '</span>' + (classList ? '<span class="cls">.' + classList + '</span>' : '');
    }, true);

    document.addEventListener('click', (e) => {
      if (!active) return;
      
      // Prevent navigation or other default actions
      e.preventDefault();
      e.stopPropagation();

      const target = e.target;
       if (target === overlay || target === label || target === selectionOverlay || target.tagName === 'BODY' || target.tagName === 'HTML') {
        return;
      }

      // Update Selection Overlay
      const rect = target.getBoundingClientRect();
      selectionOverlay.style.display = 'block';
      selectionOverlay.style.top = rect.top + 'px';
      selectionOverlay.style.left = rect.left + 'px';
      selectionOverlay.style.width = rect.width + 'px';
      selectionOverlay.style.height = rect.height + 'px';

      selectedElement = target;

      // Post message to parent
      const tagName = target.tagName.toLowerCase();
      const classList = Array.from(target.classList).join(' ');
      const cssPath = getCssPath(target);
      const text = target.innerText ? target.innerText.substring(0, 50) : '';

      window.parent.postMessage({
        type: 'ELEMENT_SELECTED',
        payload: {
          tagName,
          classList,
          text,
          selector: cssPath
        }
      }, '*');

    }, true);
    
    // Update overlay positions on scroll
    window.addEventListener('scroll', () => {
       if(selectedElement) {
          const rect = selectedElement.getBoundingClientRect();
          selectionOverlay.style.top = rect.top + 'px';
          selectionOverlay.style.left = rect.left + 'px';
       }
       // Hide hover overlay on scroll to prevent mismatch
       overlay.style.display = 'none';
       label.style.display = 'none';
    }, true);

  })();
</script>
`;

export const PreviewFrame: React.FC<PreviewFrameProps> = ({ code, refreshTrigger, isInspecting = false }) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (iframeRef.current) {
      // Inject the inspector script before the closing body tag
      // If </body> is not found (rare), append it to the end
      const codeWithInspector = code.includes('</body>')
        ? code.replace('</body>', `${INSPECTOR_SCRIPT}</body>`)
        : code + INSPECTOR_SCRIPT;

      const blob = new Blob([codeWithInspector], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      iframeRef.current.src = url;

      // Ensure inspector state is synced after load
      const handleLoad = () => {
        iframeRef.current?.contentWindow?.postMessage({ type: 'TOGGLE_INSPECTOR', value: isInspecting }, '*');
      };
      
      iframeRef.current.addEventListener('load', handleLoad);

      return () => {
        URL.revokeObjectURL(url);
        iframeRef.current?.removeEventListener('load', handleLoad);
      };
    }
  }, [code, refreshTrigger]);

  // Handle runtime toggling without reloading iframe
  useEffect(() => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage({ type: 'TOGGLE_INSPECTOR', value: isInspecting }, '*');
    }
  }, [isInspecting]);

  return (
    <div className="w-full h-full bg-white rounded-lg overflow-hidden shadow-2xl border border-gray-800 relative">
      <div className="h-8 bg-gray-900 flex items-center px-4 space-x-2 border-b border-gray-800">
        <div className="w-3 h-3 rounded-full bg-red-500/80"></div>
        <div className="w-3 h-3 rounded-full bg-yellow-500/80"></div>
        <div className="w-3 h-3 rounded-full bg-green-500/80"></div>
        <div className="ml-4 text-xs text-gray-500 font-mono flex items-center space-x-2">
          <span>localhost:3000</span>
          {isInspecting && (
            <span className="text-indigo-400 bg-indigo-500/10 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider font-bold">Inspector Active</span>
          )}
        </div>
      </div>
      <iframe
        ref={iframeRef}
        title="Live Preview"
        className="w-full h-[calc(100%-2rem)] bg-white"
        sandbox="allow-scripts allow-modals allow-forms allow-popups allow-same-origin"
      />
    </div>
  );
};
