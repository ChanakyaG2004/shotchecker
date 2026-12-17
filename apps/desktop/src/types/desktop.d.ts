export {};

declare global {
  interface Window {
    shotcheck: {
      selectFolder(): Promise<string | null>;
      revealPhoto(photoId: string): Promise<void>;
      getBackendConfig(): Promise<{ baseUrl: string; token: string }>;
    };
  }
}
