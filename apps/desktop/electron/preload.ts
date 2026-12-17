import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('shotcheck', {
  selectFolder: (): Promise<string | null> => ipcRenderer.invoke('desktop:select-folder'),
  revealPhoto: (photoId: string): Promise<void> => ipcRenderer.invoke('desktop:reveal-photo', photoId),
  getBackendConfig: (): Promise<{ baseUrl: string; token: string }> => ipcRenderer.invoke('desktop:config'),
});
