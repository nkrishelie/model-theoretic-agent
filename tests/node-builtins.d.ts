declare module 'node:child_process' {
  export interface SpawnSyncOptionsWithStringEncoding {
    input?: string;
    encoding: 'utf-8';
    timeout?: number;
  }
  export interface SpawnSyncReturns<T> {
    status: number | null;
    stdout: T;
    stderr: T;
  }
  export function spawnSync(
    command: string,
    args: string[],
    options: SpawnSyncOptionsWithStringEncoding
  ): SpawnSyncReturns<string>;
}

declare module 'node:fs' {
  const fs: {
    existsSync(path: string): boolean;
    readFileSync(path: string, encoding: string): string;
  };
  export default fs;
}
