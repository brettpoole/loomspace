import type { MessageContentType, MessageContent, ChatMessage, MediaAttachment } from './types';
export type { MediaAttachment };

// File processing utilities
export async function processFile(file: File): Promise<MediaAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1]; // Remove data URL prefix
      
      resolve({
        id: `media-${crypto.randomUUID()}`,
        type: file.type.startsWith('image/') ? 'image' : 'document',
        filename: file.name,
        mimeType: file.type,
        size: file.size,
        data: base64,
        preview: file.type.startsWith('image/') ? result : file.name
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export function validateFile(file: File): { valid: boolean; error?: string } {
  const MAX_SIZE = 4 * 1024 * 1024; // 4MB
  const ALLOWED_TYPES = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'application/pdf', 'text/plain', 'text/markdown'
  ];

  if (file.size > MAX_SIZE) {
    return { valid: false, error: 'File too large (max 4MB)' };
  }

  if (!ALLOWED_TYPES.includes(file.type)) {
    return { valid: false, error: 'File type not supported' };
  }

  return { valid: true };
}

// Verify image magic bytes to catch MIME spoofing
export async function verifyImageBytes(file: File): Promise<{ valid: boolean; error?: string }> {
  if (file.type === 'image/png') {
    const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const pngHeader = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (!bytes.every((b, i) => b === pngHeader[i])) {
      return { valid: false, error: `${file.name}: file is not a valid PNG image` };
    }
  } else if (file.type === 'image/jpeg') {
    const bytes = new Uint8Array(await file.slice(0, 3).arrayBuffer());
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
      return { valid: false, error: `${file.name}: file is not a valid JPEG image` };
    }
  }
  return { valid: true };
}

// Message content utilities
export function createTextMessage(text: string): MessageContent {
  return {
    type: 'text',
    text
  };
}

export function createMixedMessage(text: string, attachments: MediaAttachment[]): MessageContent {
  if (attachments.length === 0) {
    return createTextMessage(text);
  }
  
  return {
    type: attachments.length === 1 && !text ? attachments[0].type : 'mixed',
    text: text || undefined,
    attachments
  };
}

// Backward compatibility - migrate old text messages to new format
export function migrateMessage(oldMessage: unknown): ChatMessage {
  if (!oldMessage || typeof oldMessage !== 'object') {
    // Return a minimal valid ChatMessage for empty/invalid input.
    return {
      id: '',
      role: 'user',
      content: createTextMessage(''),
      text: '',
    };
  }
  // If already has content object, it's already migrated
  const msg = oldMessage as Record<string, unknown>;
  if (msg.content && typeof msg.content === 'object') {
    return oldMessage as ChatMessage;
  }

  // Migrate old text-only message
  const text = (msg.text as string) || (msg.content as string) || '';
  return {
    id: typeof msg.id === 'string' ? msg.id : undefined,
    role: (msg.role as string) ?? 'user',
    content: createTextMessage(text),
    text: text // Keep for backward compatibility — clean up after migration period ends
  } as ChatMessage;
}

// Extract text content for API calls and display
export function getMessageText(message: ChatMessage): string {
  if (message.content?.text) {
    return message.content.text;
  }
  // Fallback to old text field during migration period
  return message.text || '';
}

// Check if message has attachments
export function hasAttachments(message: ChatMessage): boolean {
  return (message.content?.attachments?.length ?? 0) > 0;
}

// Get attachments of specific type
export function getAttachmentsByType(message: ChatMessage, type: 'image' | 'document'): MediaAttachment[] {
  return message.content?.attachments?.filter(att => att.type === type) || [];
}

// Decode base64-encoded UTF-8 text (e.g. text/plain or text/markdown attachments)
// so their contents can be inlined into a model request.
export function decodeBase64Text(base64: string): string {
  try {
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

// Language to file extension mapping
const LANGUAGE_EXTENSIONS: Record<string, string> = {
  javascript: 'js',
  typescript: 'ts',
  python: 'py',
  java: 'java',
  csharp: 'cs',
  cpp: 'cpp',
  c: 'c',
  go: 'go',
  rust: 'rs',
  ruby: 'rb',
  php: 'php',
  swift: 'swift',
  kotlin: 'kt',
  scala: 'scala',
  r: 'r',
  matlab: 'm',
  perl: 'pl',
  bash: 'sh',
  shell: 'sh',
  zsh: 'sh',
  sql: 'sql',
  html: 'html',
  xml: 'xml',
  css: 'css',
  scss: 'scss',
  less: 'less',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'toml',
  markdown: 'md',
  plaintext: 'txt',
  text: 'txt',
};

// Get file extension for a programming language
export function getLanguageExtension(language: string | undefined): string {
  if (!language) return 'txt';
  const normalized = language.toLowerCase().trim();
  return LANGUAGE_EXTENSIONS[normalized] || normalized.slice(0, 4) || 'txt';
}

// Download code block content as a file
export function downloadCodeBlock(code: string, language?: string): void {
  const extension = getLanguageExtension(language);
  const timestamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const filename = `code_${timestamp}.${extension}`;
  
  const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(link.href);
}

// Check if a MIME type is a safe-to-preview image
export function isPreviewableImage(mimeType: string): boolean {
  return /^image\/(jpeg|png|gif|webp|svg\+xml)$/.test(mimeType);
}

// Check if a MIME type is text-like (safe to render as text)
export function isTextLike(mimeType: string): boolean {
  return /^text\/|\/json$|\/xml$|\/javascript$|\/typescript$|^application\/(json|xml)/.test(mimeType);
}

// Check if a MIME type is a PDF
export function isPdf(mimeType: string): boolean {
  return mimeType === 'application/pdf';
}

// Download an attachment with proper encoding
export function downloadAttachment(attachment: MediaAttachment): void {
  const link = document.createElement('a');
  link.href = attachment.data;
  link.download = attachment.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// Check if an attachment can be previewed in the modal
export function canPreview(mimeType: string): boolean {
  return isPreviewableImage(mimeType) || isTextLike(mimeType) || isPdf(mimeType);
}

// Extract text content from base64-encoded attachment
export function extractTextContent(attachment: MediaAttachment): string {
  try {
    // Data URL format: "data:text/plain;base64,..."
    // Or just base64: "SGVsbG8gV29ybGQ="
    const base64 = attachment.data.includes('base64,')
      ? attachment.data.split('base64,')[1]
      : attachment.data;
    const text = decodeBase64Text(base64);
    return text;
  } catch (e) {
    return '[Could not decode text content]';
  }
}

// Get programming language for syntax highlighting from MIME type
export function getLanguageFromMimeType(mimeType: string): string | undefined {
  const mimeToLang: Record<string, string> = {
    'text/plain': 'plaintext',
    'application/json': 'json',
    'application/xml': 'xml',
    'text/html': 'html',
    'text/css': 'css',
    'text/javascript': 'javascript',
    'application/javascript': 'javascript',
    'text/typescript': 'typescript',
    'application/typescript': 'typescript',
    'text/python': 'python',
    'text/x-python': 'python',
    'text/x-sh': 'bash',
    'text/x-shellscript': 'bash',
  };
  return mimeToLang[mimeType];
}