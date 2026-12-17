import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent } from 'electron';
import path from 'node:path';
import type { BackendConfig } from './backend';

export function registerNativeApi(window: BrowserWindow, config: BackendConfig): void {
  function trusted(event: IpcMainInvokeEvent): void {
    if (event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame) throw new Error('Untrusted caller');
  }
  ipcMain.handle('desktop:config', event => { trusted(event); return config; });
  ipcMain.handle('desktop:select-folder', async event => {
    trusted(event);
    const result = await dialog.showOpenDialog(window, { title: 'Add a photo library', buttonLabel: 'Add Library', properties: ['openDirectory'] });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });
  ipcMain.handle('desktop:reveal-photo', async (event, photoId: unknown) => {
    trusted(event);
    if (typeof photoId !== 'string' || !/^[0-9a-f-]{36}$/i.test(photoId)) throw new Error('Invalid photo ID');
    const response = await fetch(`${config.baseUrl}/api/photos/${photoId}/original-location`, {
      headers: config.token ? { Authorization: `Bearer ${config.token}` } : {}, signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error('The original photo is unavailable. Check its folder.');
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || !('path' in data) || typeof data.path !== 'string' || !path.isAbsolute(data.path)) throw new Error('Invalid original photo path');
    shell.showItemInFolder(data.path);
  });
}
