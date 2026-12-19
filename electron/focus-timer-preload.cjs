const { contextBridge, ipcRenderer } = require('electron')

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

contextBridge.exposeInMainWorld('mydesk', {
  focusTimer: {
    state: () => ipcRenderer.invoke('focus-timer:state'),
    pause: id => ipcRenderer.invoke('focus-timer:pause', id),
    resume: id => ipcRenderer.invoke('focus-timer:resume', id),
    finish: (id, cancel) => ipcRenderer.invoke('focus-timer:finish', id, cancel),
    hide: () => ipcRenderer.invoke('focus-timer:hide'),
    onUpdated: callback => subscribe('focus:updated', callback),
    onCompleted: callback => subscribe('focus:completed', callback),
    onThemeUpdated: callback => subscribe('focus-timer:theme-updated', callback),
  },
})
