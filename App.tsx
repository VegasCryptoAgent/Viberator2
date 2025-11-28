import React, { useState, useCallback, useEffect, useRef } from 'react';
import { ChatInterface } from './components/ChatInterface';
import { PreviewFrame } from './components/PreviewFrame';
import { CodeEditor } from './components/CodeEditor';
import { generateWebsite, generateImage } from './services/gemini';
import { Message, ViewMode } from './types';
import { 
  Eye, Code, Download, Monitor, Smartphone, Tablet, 
  Shuffle, ScanEye, LayoutTemplate, X, Plus, Box,
  Undo2, Redo2, ChevronDown, FileCode, FileType,
  Upload, ImagePlus, RotateCcw, History, Clock
} from 'lucide-react';

const INITIAL_CODE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to VibeBrater</title>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-900 text-white flex items-center justify-center min-h-screen">
  <div class="text-center space-y-4 animate-pulse">
    <h1 class="text-4xl font-bold tracking-tighter">Waiting to vibrate you...</h1>
    <p class="text-slate-400">Describe a website or upload a sketch to begin.</p>
  </div>
</body>
</html>`;

const STORAGE_KEYS = {
  CODE: 'vibebrater_code',
  MESSAGES: 'vibebrater_messages',
  HISTORY: 'vibebrater_history',
  HISTORY_INDEX: 'vibebrater_history_index'
};

const COMPONENT_LIBRARY = [
  {
    category: "Layout",
    items: [
      { name: "Hero Section", prompt: "Add a modern Hero section with a headline, subheadline, CTA buttons (primary and secondary), and a relevant background image." },
      { name: "Navbar", prompt: "Add a responsive sticky Navbar with logo, navigation links, and a mobile menu." },
      { name: "Footer", prompt: "Add a clean Footer with columns for links, social icons, and copyright text." },
    ]
  },
  {
    category: "Content",
    items: [
      { name: "Feature Grid", prompt: "Add a Features section using a grid layout with Lucide icons, titles, and descriptions using Card components." },
      { name: "Testimonials", prompt: "Add a Testimonials carousel or grid with user avatars, names, and quotes using Card components." },
      { name: "Pricing Table", prompt: "Add a Pricing section with 3 tiered Cards (Basic, Pro, Enterprise) highlighting the best value with a Badge." },
      { name: "Gallery", prompt: "Add a masonry style Image Gallery with hover effects." },
    ]
  },
  {
    category: "Navigation",
    items: [
      { name: "Tabs", prompt: "Add a Tabs component that switches content between 3 sections (e.g., Overview, Specs, Reviews) using React state." },
      { name: "Breadcrumbs", prompt: "Add a Breadcrumb navigation trail above the main content." },
      { name: "Pagination", prompt: "Add a Pagination control with Previous, Next, and numbered page buttons." },
    ]
  },
  {
    category: "Forms",
    items: [
      { name: "Contact Form", prompt: "Add a Contact section with a styled form (Name, Email, Message) using label and input components." },
      { name: "Newsletter", prompt: "Add a Newsletter signup component with an email input and subscribe button." },
      { name: "Login Modal", prompt: "Add a Login Modal that opens on button click, featuring email/password inputs." },
    ]
  },
  {
    category: "Feedback & UI",
    items: [
      { name: "Alert Banner", prompt: "Add an informational Alert/Banner component at the top of the page." },
      { name: "Accordion / FAQ", prompt: "Add an FAQ section using an Accordion component pattern." },
      { name: "Stats Counter", prompt: "Add a Statistics section with large animated numbers and labels." },
      { name: "Skeleton Loader", prompt: "Add a Skeleton loading state example (gray pulsing bars) representing a content card." },
    ]
  }
];

interface SelectedElement {
  tagName: string;
  classList: string;
  text?: string;
  selector: string;
}

interface HistoryItem {
  code: string;
  label: string;
  timestamp: number;
}

export default function App() {
  const getSavedCode = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CODE);
      return saved || INITIAL_CODE;
    } catch (e) {
      console.error("Failed to load code from localStorage:", e);
      return INITIAL_CODE;
    }
  };

  const [messages, setMessages] = useState<Message[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.MESSAGES);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      console.error("Failed to load messages from localStorage:", e);
      return [];
    }
  });

  const [currentCode, setCurrentCode] = useState<string>(getSavedCode);
  
  // Undo/Redo/Rollback History State
  const [history, setHistory] = useState<HistoryItem[]>(() => {
     try {
         const saved = localStorage.getItem(STORAGE_KEYS.HISTORY);
         return saved ? JSON.parse(saved) : [{
             code: getSavedCode(),
             label: 'Initial State',
             timestamp: Date.now()
         }];
     } catch {
         return [{ code: getSavedCode(), label: 'Initial State', timestamp: Date.now() }];
     }
  });

  const [historyIndex, setHistoryIndex] = useState(() => {
      try {
          const saved = localStorage.getItem(STORAGE_KEYS.HISTORY_INDEX);
          return saved ? parseInt(saved) : 0;
      } catch {
          return 0;
      }
  });

  const [isLoading, setIsLoading] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('preview');
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [deviceWidth, setDeviceWidth] = useState<'full' | 'mobile' | 'tablet'>('full');
  const [error, setError] = useState<string | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isGeneratingAssets, setIsGeneratingAssets] = useState(false);
  
  // Session key to force re-mount of chat interface
  const [sessionKey, setSessionKey] = useState(0);

  // New state for click-to-edit context
  const [selectedElement, setSelectedElement] = useState<SelectedElement | null>(null);

  const exportMenuRef = useRef<HTMLDivElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);

  // Auto-save effect with debounce and optimization
  useEffect(() => {
    const saveState = () => {
      try {
        const optimizedMessages = messages.map(msg => ({
          ...msg,
          attachment: msg.attachment && msg.attachment.length > 1000 ? undefined : msg.attachment
        }));

        localStorage.setItem(STORAGE_KEYS.MESSAGES, JSON.stringify(optimizedMessages));
        localStorage.setItem(STORAGE_KEYS.CODE, currentCode);
        
        // Optimize history storage: if too big, trim it
        let historyToSave = history;
        if (JSON.stringify(history).length > 4 * 1024 * 1024) {
             // Keep first item and last 10 items
             historyToSave = [history[0], ...history.slice(-10)];
        }
        localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(historyToSave));
        localStorage.setItem(STORAGE_KEYS.HISTORY_INDEX, historyIndex.toString());

      } catch (e) {
        console.warn("LocalStorage quota exceeded. Auto-save paused for this session.", e);
      }
    };

    const timeoutId = setTimeout(saveState, 1000); // 1s debounce
    return () => clearTimeout(timeoutId);
  }, [currentCode, messages, history, historyIndex]);

  // Click outside to close export menu
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Listen for iframe messages (Inspector selection)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data.type === 'ELEMENT_SELECTED') {
        setSelectedElement(event.data.payload);
        setIsInspecting(false); // Auto-exit inspector mode on selection
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const handleCodeUpdate = (newCode: string, label: string = 'Update') => {
    const timestamp = Date.now();
    const newHistoryItem: HistoryItem = { code: newCode, label, timestamp };
    
    // If we are not at the end of history, slice it
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push(newHistoryItem);

    // Limit history stack size if needed (e.g. 50 items)
    if (newHistory.length > 50) {
      newHistory.shift();
    } else {
      setHistoryIndex(newHistory.length - 1);
    }
    
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1); // Ensure index points to new item
    setCurrentCode(newCode);
    setRefreshTrigger(prev => prev + 1);
  };

  const handleUndo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setCurrentCode(history[newIndex].code);
      setRefreshTrigger(prev => prev + 1);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setCurrentCode(history[newIndex].code);
      setRefreshTrigger(prev => prev + 1);
    }
  };

  const handleHistoryRestore = (index: number) => {
    setHistoryIndex(index);
    setCurrentCode(history[index].code);
    setRefreshTrigger(prev => prev + 1);
    setShowHistory(false);
  };

  const handleReset = () => {
    // Instant Reset
    localStorage.removeItem(STORAGE_KEYS.CODE);
    localStorage.removeItem(STORAGE_KEYS.MESSAGES);
    localStorage.removeItem(STORAGE_KEYS.HISTORY);
    localStorage.removeItem(STORAGE_KEYS.HISTORY_INDEX);

    setCurrentCode(INITIAL_CODE);
    setMessages([]);
    setHistory([{
      code: INITIAL_CODE,
      label: 'Initial State',
      timestamp: Date.now()
    }]);
    setHistoryIndex(0);
    setSessionKey(prev => prev + 1); // Force re-mount chat
    setRefreshTrigger(prev => prev + 1);
    setIsInspecting(false);
    setShowLibrary(false);
    setShowHistory(false);
    setSelectedElement(null);
  };

  const extractCode = (response: string): string => {
    // 1. Clean markdown code fences if present
    let clean = response.replace(/```(?:html)?/gi, '').replace(/```/g, '');
    
    // 2. Look for explicit HTML start/end
    const docTypeIndex = clean.indexOf('<!DOCTYPE');
    const htmlStartIndex = clean.indexOf('<html');
    
    const startIndex = docTypeIndex !== -1 ? docTypeIndex : htmlStartIndex;
    
    if (startIndex !== -1) {
      // Find closing tag
      const endIndex = clean.lastIndexOf('</html>');
      if (endIndex !== -1) {
        return clean.substring(startIndex, endIndex + 7);
      }
      // Fallback: take everything from start to end of string (handling truncation)
      return clean.substring(startIndex);
    }
    
    // 3. Last resort: check if it looks like HTML tags are present
    if (clean.trim().startsWith('<') && clean.includes('>')) {
      return clean;
    }

    return '';
  };

  const generateAIAssets = async (html: string) => {
    setIsGeneratingAssets(true);
    try {
      // Simple parser to find img src with pollinations
      const regex = /src="(https:\/\/image\.pollinations\.ai\/prompt\/([^"?]+)[^"]*)"/g;
      let match;
      let newHtml = html;
      let hasChanges = false;
      const matches = [];

      // Collect all matches first
      while ((match = regex.exec(html)) !== null) {
        matches.push({
          fullUrl: match[1],
          prompt: decodeURIComponent(match[2]),
          index: match.index
        });
      }

      // Process first 2 images
      for (const m of matches.slice(0, 2)) {
        try {
          // Check for width/height in params to determine aspect ratio
          const widthMatch = m.fullUrl.match(/width=(\d+)/);
          const heightMatch = m.fullUrl.match(/height=(\d+)/);
          const width = widthMatch ? parseInt(widthMatch[1]) : 1024;
          const height = heightMatch ? parseInt(heightMatch[1]) : 1024;
          
          let aspectRatio = "1:1";
          if (width > height) aspectRatio = "16:9";
          else if (height > width) aspectRatio = "9:16";

          const base64 = await generateImage(m.prompt, aspectRatio);
          if (base64) {
             newHtml = newHtml.replace(m.fullUrl, `data:image/jpeg;base64,${base64}`);
             hasChanges = true;
          }
        } catch (e) {
          console.warn("Failed to generate asset for:", m.prompt, e);
        }
      }

      if (hasChanges) {
        handleCodeUpdate(newHtml, 'AI Asset Generation');
      }

    } catch (e) {
      console.error("Asset generation loop failed", e);
    } finally {
      setIsGeneratingAssets(false);
    }
  };

  const handleSendMessage = async (text: string, image?: string) => {
    setIsLoading(true);
    setError(null);
    
    // Add User Message
    const userMsg: Message = {
      role: 'user',
      content: text,
      id: Date.now().toString(),
      timestamp: Date.now(),
      attachment: image
    };
    setMessages(prev => [...prev, userMsg]);

    try {
      // Build prompt with context if element selected
      let finalPrompt = text;
      if (selectedElement) {
        finalPrompt = `
CONTEXT: User has selected the element: <${selectedElement.tagName} class="${selectedElement.classList}"> containing text "${selectedElement.text}".
SELECTOR: ${selectedElement.selector}
TASK: ${text}
INSTRUCTION: Update ONLY this part of the code if possible, or rewrite the necessary section to achieve the change. Keep the rest of the design consistent.
`;
      }

      const generatedText = await generateWebsite(finalPrompt, currentCode, image);
      
      const code = extractCode(generatedText);

      if (code) {
        handleCodeUpdate(code, image ? 'Vision Generation' : (selectedElement ? 'Element Edit' : 'New Prompt'));
        
        const aiMsg: Message = {
          role: 'model',
          content: "I've updated the design. Let me know what you think!",
          id: (Date.now() + 1).toString(),
          timestamp: Date.now()
        };
        setMessages(prev => [...prev, aiMsg]);
        
        // Trigger background asset generation
        generateAIAssets(code);

      } else {
        throw new Error("No valid HTML code found in the response.");
      }
    } catch (err: any) {
      console.error("Generation Error:", err);
      setError(err.message || "Failed to generate design.");
      const errorMsg: Message = {
        role: 'model',
        content: `Sorry, I encountered an error: ${err.message || "Unknown error"}`,
        id: (Date.now() + 1).toString(),
        timestamp: Date.now()
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
      setSelectedElement(null);
    }
  };

  const handleRemix = async () => {
    if (isLoading) return;
    setIsLoading(true);
    
    const remixMsg: Message = {
      role: 'user',
      content: "✨ Remix this design!",
      id: Date.now().toString(),
      timestamp: Date.now()
    };
    setMessages(prev => [...prev, remixMsg]);

    try {
      // Select a random vibe style to inject
      const vibes = ["Cyberpunk Neon", "Swiss Minimalist", "Brutalism", "Glassmorphism Luxury", "Retro 90s Vaporwave"];
      const randomVibe = vibes[Math.floor(Math.random() * vibes.length)];

      const remixPrompt = `
      REMIX INSTRUCTION:
      Take the current website and REINVENT it with a "${randomVibe}" aesthetic.
      1. Change the Color Palette completely (e.g. from dark to light, or monochrome to vibrant).
      2. Change the Typography (Serif vs Sans-Serif).
      3. Change the Layout Structure (e.g. if Card grid, change to List or Masonry).
      4. Keep the core content (text/images) but present it in a totally new way.
      5. BE BOLD. Do not just change font sizes. Change the VIBE.
      `;

      const generatedText = await generateWebsite(remixPrompt, currentCode);
      const code = extractCode(generatedText);
      if (code) {
        handleCodeUpdate(code, `Remix: ${randomVibe}`);
        const aiMsg: Message = {
          role: 'model',
          content: `I've remixed the design with a ${randomVibe} style!`,
          id: (Date.now() + 1).toString(),
          timestamp: Date.now()
        };
        setMessages(prev => [...prev, aiMsg]);
        generateAIAssets(code);
      }
    } catch (err: any) {
      setError("Remix failed. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLibraryInsert = async (prompt: string, name: string) => {
    setIsLoading(true);
    setShowLibrary(false);
    
    setMessages(prev => [...prev, {
      role: 'user',
      content: `Add ${name} component`,
      id: Date.now().toString(),
      timestamp: Date.now()
    }]);

    try {
      const fullPrompt = `Add a ${name} section to the current design. ${prompt} Ensure it matches the existing theme and uses the component architecture.`;
      const generatedText = await generateWebsite(fullPrompt, currentCode);
      const code = extractCode(generatedText);
      if (code) {
        handleCodeUpdate(code, `Added ${name}`);
        setMessages(prev => [...prev, {
          role: 'model',
          content: `Added ${name} to your design.`,
          id: (Date.now() + 1).toString(),
          timestamp: Date.now()
        }]);
      }
    } catch (e) {
      setError("Failed to insert component.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExport = (type: 'html' | 'jsx' | 'tsx') => {
    if (type === 'html') {
      const blob = new Blob([currentCode], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'vibebrater-design.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      // React Export Logic
      const parser = new DOMParser();
      const doc = parser.parseFromString(currentCode, 'text/html');
      const bodyContent = doc.body.innerHTML;

      // Basic HTML to JSX/TSX conversion
      let jsx = bodyContent
        .replace(/class=/g, 'className=')
        .replace(/for=/g, 'htmlFor=')
        .replace(/<!--(.*?)-->/g, '{/*$1*/}')
        .replace(/style="([^"]*)"/g, 'style={{}}') 
        .replace(/<br>/g, '<br />')
        .replace(/<hr>/g, '<hr />')
        .replace(/<img([^>]*)>/g, '<img$1 />')
        .replace(/<input([^>]*)>/g, '<input$1 />')
        .replace(/tabindex=/g, 'tabIndex=')
        .replace(/autoplay/g, 'autoPlay')
        .replace(/playsinline/g, 'playsInline')
        .replace(/muted/g, 'muted')
        .replace(/loop/g, 'loop')
        .replace(/stroke-width=/g, 'strokeWidth=')
        .replace(/stroke-linecap=/g, 'strokeLinecap=')
        .replace(/stroke-linejoin=/g, 'strokeLinejoin=');

      const componentCode = `import React from 'react';\nimport { ${['LucideIcon', 'ArrowRight', 'Check', 'Star', 'Menu', 'X', 'ChevronDown', 'Mail', 'Github', 'Twitter', 'Linkedin'].join(', ')} } from 'lucide-react';\n\nexport default function GeneratedPage() {\n  return (\n    <div className="min-h-screen bg-background">\n      ${jsx}\n    </div>\n  );\n}`;
      
      const blob = new Blob([componentCode], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vibebrater-component.${type}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
    setShowExportMenu(false);
  };

  const handleAssetUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && selectedElement) {
       // Limit to 1.5MB for local assets
       if (file.size > 1.5 * 1024 * 1024) {
          alert("File is too large. Please keep uploads under 1.5MB.");
          return;
       }

       const reader = new FileReader();
       reader.onload = (ev) => {
         const base64 = ev.target?.result as string;
         if (base64) {
           const parser = new DOMParser();
           const doc = parser.parseFromString(currentCode, 'text/html');
           const el = doc.querySelector(selectedElement.selector);
           if (el) {
             el.setAttribute('src', base64);
             if (el.tagName === 'VIDEO') {
                el.setAttribute('autoplay', '');
                el.setAttribute('loop', '');
                el.setAttribute('muted', '');
                el.setAttribute('playsinline', '');
             }
             handleCodeUpdate(doc.documentElement.outerHTML, 'Asset Upload');
             setSelectedElement(null);
           }
         }
       };
       reader.readAsDataURL(file);
    }
    if (assetInputRef.current) assetInputRef.current.value = '';
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleUndo, handleRedo]);

  return (
    <div className="flex h-screen bg-gray-950 text-white font-sans overflow-hidden">
      {/* Left Sidebar: Chat */}
      <div className="w-[350px] flex-shrink-0 flex flex-col border-r border-gray-800 z-30 relative bg-gray-900">
        <ChatInterface 
          key={sessionKey}
          messages={messages} 
          isLoading={isLoading} 
          onSendMessage={handleSendMessage}
          onNewChat={handleReset}
          error={error}
        />
        {selectedElement && (
           <div className="absolute bottom-[80px] left-4 right-4 bg-emerald-900/90 border border-emerald-500/50 p-3 rounded-lg shadow-lg flex justify-between items-center backdrop-blur-md">
             <div className="text-xs text-emerald-100 truncate flex-1 mr-2">
               <span className="font-bold block text-emerald-400">Target Locked:</span> 
               {selectedElement.tagName.toLowerCase()}.{selectedElement.classList.substring(0, 20)}...
             </div>
             
             <div className="flex space-x-1">
               {(selectedElement.tagName === 'IMG' || selectedElement.tagName === 'VIDEO') && (
                 <button 
                   onClick={() => assetInputRef.current?.click()}
                   className="p-1.5 bg-emerald-700 hover:bg-emerald-600 rounded text-white transition-colors"
                   title="Replace Media"
                 >
                   <Upload size={14} />
                 </button>
               )}
               <button 
                 onClick={() => setSelectedElement(null)}
                 className="p-1.5 bg-emerald-800 hover:bg-emerald-700 rounded text-emerald-200 transition-colors"
               >
                 <X size={14} />
               </button>
             </div>
             <input type="file" ref={assetInputRef} className="hidden" accept="image/*,video/*" onChange={handleAssetUpload} />
           </div>
        )}
      </div>

      {/* Right Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-gray-950 relative">
        {/* Toolbar */}
        <header className="h-16 border-b border-gray-800 flex items-center justify-between px-6 bg-gray-900/80 backdrop-blur-md relative z-20">
           <div className="flex items-center space-x-4">
             <div className="flex bg-gray-800 rounded-lg p-1 border border-gray-700">
               <button
                 onClick={() => setViewMode('preview')}
                 className={`flex items-center px-3 py-1.5 rounded-md text-sm transition-all ${viewMode === 'preview' ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white'}`}
               >
                 <Eye size={16} className="mr-2" /> Preview
               </button>
               <button
                 onClick={() => setViewMode('code')}
                 className={`flex items-center px-3 py-1.5 rounded-md text-sm transition-all ${viewMode === 'code' ? 'bg-indigo-600 text-white shadow-sm' : 'text-gray-400 hover:text-white'}`}
               >
                 <Code size={16} className="mr-2" /> Code
               </button>
             </div>

             {viewMode === 'preview' && (
               <div className="flex bg-gray-800 rounded-lg p-1 border border-gray-700">
                 <button 
                   onClick={() => setDeviceWidth('full')}
                   className={`p-1.5 rounded hover:bg-gray-700 transition-colors ${deviceWidth === 'full' ? 'text-indigo-400 bg-gray-700' : 'text-gray-400'}`}
                   title="Desktop"
                 >
                   <Monitor size={16} />
                 </button>
                 <button 
                   onClick={() => setDeviceWidth('tablet')}
                   className={`p-1.5 rounded hover:bg-gray-700 transition-colors ${deviceWidth === 'tablet' ? 'text-indigo-400 bg-gray-700' : 'text-gray-400'}`}
                   title="Tablet"
                 >
                   <Tablet size={16} />
                 </button>
                 <button 
                   onClick={() => setDeviceWidth('mobile')}
                   className={`p-1.5 rounded hover:bg-gray-700 transition-colors ${deviceWidth === 'mobile' ? 'text-indigo-400 bg-gray-700' : 'text-gray-400'}`}
                   title="Mobile"
                 >
                   <Smartphone size={16} />
                 </button>
               </div>
             )}

             <div className="flex items-center space-x-1 ml-2">
                <button 
                  onClick={handleUndo} 
                  disabled={historyIndex <= 0}
                  className="p-2 text-gray-400 hover:text-white disabled:opacity-30 disabled:hover:text-gray-400 transition-colors"
                  title="Undo (Ctrl+Z)"
                >
                  <Undo2 size={18} />
                </button>
                <button 
                  onClick={handleRedo} 
                  disabled={historyIndex >= history.length - 1}
                  className="p-2 text-gray-400 hover:text-white disabled:opacity-30 disabled:hover:text-gray-400 transition-colors"
                  title="Redo (Ctrl+Y)"
                >
                  <Redo2 size={18} />
                </button>
                <button
                  onClick={handleReset}
                  className="p-2 text-gray-400 hover:text-red-400 transition-colors"
                  title="Reset / New Project"
                >
                  <RotateCcw size={18} />
                </button>
             </div>
           </div>

           <div className="flex items-center space-x-3">
             {isGeneratingAssets && (
               <div className="flex items-center space-x-2 text-xs text-indigo-400 bg-indigo-500/10 px-3 py-1.5 rounded-full border border-indigo-500/20 animate-pulse">
                 <ImagePlus size={14} />
                 <span>Generating Assets...</span>
               </div>
             )}

             <button
               onClick={() => setIsInspecting(!isInspecting)}
               className={`p-2 rounded-lg border transition-all ${isInspecting ? 'bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-500/20' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-white hover:border-gray-600'}`}
               title="Inspect Element to Edit"
             >
               <ScanEye size={18} />
             </button>

             <button
               onClick={() => setShowHistory(!showHistory)}
               className={`p-2 rounded-lg border transition-all ${showHistory ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-white'}`}
               title="Version History"
             >
               <History size={18} />
             </button>

             <button
               onClick={handleRemix}
               disabled={isLoading || currentCode === INITIAL_CODE}
               className="flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-indigo-900/20"
             >
               <Shuffle size={16} className="mr-2" /> Remix
             </button>

             <button
               onClick={() => setShowLibrary(!showLibrary)}
               className={`flex items-center px-4 py-2 bg-gray-800 border border-gray-700 hover:border-gray-600 text-white rounded-lg text-sm font-medium transition-colors ${showLibrary ? 'border-indigo-500 text-indigo-400' : ''}`}
             >
               <LayoutTemplate size={16} className="mr-2" /> Library
             </button>

             <div className="relative" ref={exportMenuRef}>
               <button
                 onClick={() => setShowExportMenu(!showExportMenu)}
                 disabled={currentCode === INITIAL_CODE}
                 className="flex items-center px-4 py-2 bg-gray-800 border border-gray-700 hover:border-gray-600 text-white rounded-lg text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
               >
                 <Download size={16} className="mr-2" /> Export <ChevronDown size={14} className="ml-2 opacity-50" />
               </button>
               
               {showExportMenu && (
                 <div className="absolute right-0 mt-2 w-48 bg-gray-800 border border-gray-700 rounded-lg shadow-xl z-50 overflow-hidden">
                   <button 
                     onClick={() => handleExport('html')}
                     className="w-full text-left px-4 py-3 text-sm text-gray-300 hover:bg-gray-700 hover:text-white flex items-center"
                   >
                     <FileCode size={16} className="mr-2 text-orange-400" /> HTML File
                   </button>
                   <button 
                     onClick={() => handleExport('jsx')}
                     className="w-full text-left px-4 py-3 text-sm text-gray-300 hover:bg-gray-700 hover:text-white flex items-center border-t border-gray-700"
                   >
                     <FileType size={16} className="mr-2 text-blue-400" /> React (.jsx)
                   </button>
                   <button 
                     onClick={() => handleExport('tsx')}
                     className="w-full text-left px-4 py-3 text-sm text-gray-300 hover:bg-gray-700 hover:text-white flex items-center border-t border-gray-700"
                   >
                     <FileType size={16} className="mr-2 text-blue-500" /> React (.tsx)
                   </button>
                 </div>
               )}
             </div>
           </div>
        </header>

        {/* Main Workspace */}
        <div className="flex-1 overflow-hidden relative bg-[url('https://grainy-gradients.vercel.app/noise.svg')] bg-opacity-5">
           <div className={`w-full h-full flex items-center justify-center p-4 transition-all duration-300 ${deviceWidth === 'mobile' ? 'max-w-md mx-auto py-8' : deviceWidth === 'tablet' ? 'max-w-3xl mx-auto py-8' : ''}`}>
              {viewMode === 'preview' ? (
                <div className={`w-full h-full transition-all duration-300 shadow-2xl ${
                  deviceWidth === 'mobile' ? 'aspect-[9/19] max-h-full min-w-[320px]' : 
                  deviceWidth === 'tablet' ? 'h-[800px]' : 'h-full'
                }`}>
                  <PreviewFrame code={currentCode} refreshTrigger={refreshTrigger} isInspecting={isInspecting} />
                </div>
              ) : (
                <CodeEditor code={currentCode} />
              )}
           </div>

           {/* Component Library Slide-over */}
           {showLibrary && (
             <div className="absolute top-0 right-0 h-full w-80 bg-gray-900/95 backdrop-blur-xl border-l border-gray-800 shadow-2xl transform transition-transform z-40 flex flex-col">
               <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                 <h2 className="font-semibold text-white">Component Library</h2>
                 <button onClick={() => setShowLibrary(false)} className="text-gray-400 hover:text-white">
                   <X size={18} />
                 </button>
               </div>
               <div className="flex-1 overflow-y-auto p-4 space-y-6">
                 {COMPONENT_LIBRARY.map((category) => (
                   <div key={category.category}>
                     <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3">{category.category}</h3>
                     <div className="grid grid-cols-1 gap-2">
                       {category.items.map((item) => (
                         <button
                           key={item.name}
                           onClick={() => handleLibraryInsert(item.prompt, item.name)}
                           disabled={isLoading}
                           className="flex items-center justify-between p-3 rounded-lg bg-gray-800 hover:bg-gray-700 border border-gray-700 hover:border-gray-600 transition-all text-left group"
                         >
                           <span className="text-sm text-gray-300 group-hover:text-white">{item.name}</span>
                           <Plus size={14} className="text-gray-500 group-hover:text-indigo-400" />
                         </button>
                       ))}
                     </div>
                   </div>
                 ))}
               </div>
             </div>
           )}

           {/* History Rollback Slide-over */}
           {showHistory && (
             <div className="absolute top-0 right-0 h-full w-80 bg-gray-900/95 backdrop-blur-xl border-l border-gray-800 shadow-2xl transform transition-transform z-40 flex flex-col">
               <div className="p-4 border-b border-gray-800 flex justify-between items-center">
                 <h2 className="font-semibold text-white flex items-center">
                   <Clock size={16} className="mr-2" /> Version History
                 </h2>
                 <button onClick={() => setShowHistory(false)} className="text-gray-400 hover:text-white">
                   <X size={18} />
                 </button>
               </div>
               <div className="flex-1 overflow-y-auto p-4 space-y-3">
                 {[...history].reverse().map((item, reverseIndex) => {
                   const originalIndex = history.length - 1 - reverseIndex;
                   const isActive = originalIndex === historyIndex;
                   return (
                     <button
                       key={item.timestamp}
                       onClick={() => handleHistoryRestore(originalIndex)}
                       className={`w-full flex items-start p-3 rounded-lg border transition-all text-left ${
                         isActive 
                           ? 'bg-indigo-900/20 border-indigo-500/50' 
                           : 'bg-gray-800/50 border-gray-700 hover:bg-gray-800'
                       }`}
                     >
                       <div className={`mt-1 w-2 h-2 rounded-full mr-3 flex-shrink-0 ${isActive ? 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.5)]' : 'bg-gray-600'}`} />
                       <div className="flex-1 min-w-0">
                         <p className={`text-sm font-medium ${isActive ? 'text-indigo-300' : 'text-gray-300'}`}>
                           {item.label}
                         </p>
                         <p className="text-xs text-gray-500 mt-1">
                           {new Date(item.timestamp).toLocaleTimeString()}
                         </p>
                       </div>
                       {isActive && <div className="text-xs text-indigo-400 font-mono ml-2">Active</div>}
                     </button>
                   );
                 })}
               </div>
             </div>
           )}

        </div>
      </div>
    </div>
  );
}