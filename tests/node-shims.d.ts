// Minimal ambient declarations for the Node builtins used by the script-level
// theme test. The project deliberately avoids a dependency on @types/node, so
// only the handful of members that test needs are declared here.
declare module 'node:fs' {
  // Node's Buffer is a Uint8Array; declaring it as one lets tests build a
  // DataView over the bytes (the PNG IHDR check) without @types/node.
  interface BufferLike extends Uint8Array {
    subarray(start: number, end?: number): BufferLike
    toString(encoding?: 'ascii' | 'utf8'): string
  }

  export function readFileSync(path: string): BufferLike
  export function readFileSync(path: string, encoding: 'utf8'): string
  export function existsSync(path: string): boolean
  export function statSync(path: string): { size: number }
}

declare module 'node:path' {
  export function resolve(...paths: string[]): string
}

declare const process: {
  cwd(): string
}
