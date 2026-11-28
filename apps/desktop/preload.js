const { contextBridge } = require("electron");
contextBridge.exposeInMainWorld("goldenDesktop", { bundled: true, platform: process.platform });
