// Augment the NodeJS namespace to include API_KEY in ProcessEnv
// This resolves the conflict where 'process' is already declared by environment types (e.g. @types/node).
declare namespace NodeJS {
  interface ProcessEnv {
    API_KEY: string;
    [key: string]: string | undefined;
  }
}
