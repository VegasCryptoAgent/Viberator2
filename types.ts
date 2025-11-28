export interface Message {
  role: 'user' | 'model';
  content: string;
  id: string;
  timestamp: number;
  attachment?: string; // Base64 data URL for images
}

export type ViewMode = 'preview' | 'code';

export interface GeneratedCode {
  html: string;
  explanation: string;
}