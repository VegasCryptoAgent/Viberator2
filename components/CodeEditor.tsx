import React from 'react';
import { Copy, Check } from 'lucide-react';

interface CodeEditorProps {
  code: string;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({ code }) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative w-full h-full bg-[#1e1e1e] rounded-lg overflow-hidden shadow-2xl border border-gray-800 flex flex-col">
      <div className="h-10 bg-[#252526] flex items-center justify-between px-4 border-b border-[#333]">
        <span className="text-xs text-gray-400 font-mono">index.html</span>
        <button
          onClick={handleCopy}
          className="flex items-center space-x-1 text-xs text-gray-400 hover:text-white transition-colors"
        >
          {copied ? <Check size={14} className="text-green-500" /> : <Copy size={14} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <div className="flex-1 overflow-auto p-4 custom-scrollbar">
        <pre className="text-sm font-mono text-gray-300 whitespace-pre font-[JetBrains Mono]">
          <code>{code}</code>
        </pre>
      </div>
    </div>
  );
};