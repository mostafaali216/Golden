// تطبيق ويندوز: يعرض واجهة Golden المضمنة محليًا (بروتوكول app://golden) ويتصل بخادم الموقع نفسه عبر API.
const { app, BrowserWindow, protocol, net, shell, Menu, session } = require("electron");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();

let win;
function create() {
  win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 980, minHeight: 640, title: "Golden", backgroundColor: "#0b1b3a",
    icon: path.join(__dirname, "build", "icon.png"), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  Menu.setApplicationMenu(null);
  win.loadURL("app://golden/index.html");
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://golden")) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
}
app.whenReady().then(() => {
  const www = path.join(__dirname, "www");
  protocol.handle("app", req => {
    const u = new URL(req.url); let p = decodeURIComponent(u.pathname); if (p === "/" || !path.extname(p)) p = "/index.html";
    const file = path.normalize(path.join(www, p));
    if (!file.startsWith(www)) return new Response("forbidden", { status: 403 });
    return net.fetch(pathToFileURL(file).toString());
  });
  // السماح بالميكروفون والكاميرا والإشعارات (تسجيل الصوت في محادثات الفريق)
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(["media", "notifications", "clipboard-sanitized-write", "fullscreen"].includes(perm)));
  create();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) create(); });
});
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
