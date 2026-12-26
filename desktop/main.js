// Veterinary Clinic Management System for Windows: a desktop window around the live web app.
// Data lives in the app's IndexedDB and syncs with the server exactly as in the browser;
// the service worker caches the app so it opens offline after the first run.
const { app, BrowserWindow, shell, Menu, session } = require("electron");
const path = require("path");
const fs = require("fs");

const APP_URL = (() => {
  try {
    // An optional config.json next to the .exe overrides the built-in address.
    const local = path.join(path.dirname(process.execPath), "config.json");
    const file = fs.existsSync(local) ? local : path.join(__dirname, "config.json");
    return JSON.parse(fs.readFileSync(file, "utf8")).url.replace(/\/+$/, "");
  } catch {
    return "https://vetcare-pro-npvk.onrender.com";
  }
})();
const ORIGIN = new URL(APP_URL).origin;
// Sign-in providers (Clerk, Google) must open inside the app so the session lands here.
const AUTH_HOSTS = [/\.clerk\.accounts\.dev$/, /\.clerk\.com$/, /^clerk\./, /accounts\.google\.com$/, /\.accounts\.google\.com$/];
const isInternal = (u) => {
  try {
    const url = new URL(u);
    return url.origin === ORIGIN || AUTH_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
};

// Windows keeps the sign-in and any unsynced records in a folder named after the program,
// so a computer that ran it under an earlier name goes on using that folder.
const earlier = ["إدارة العيادة البيطرية الذكي", "VetCare Pro", "vetcare-pro-desktop"]
  .map((name) => path.join(app.getPath("appData"), name))
  .find((dir) => fs.existsSync(path.join(dir, "Partitions", "vetcare")));
if (earlier) app.setPath("userData", earlier);

if (!app.requestSingleInstanceLock()) app.quit();

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 360,
    minHeight: 500,
    title: "نظام إدارة العيادة البيطرية",
    icon: path.join(__dirname, "build", "icon.png"),
    backgroundColor: "#F3F5FA",
    autoHideMenuBar: true,
    webPreferences: { partition: "persist:vetcare", contextIsolation: true, sandbox: true },
  });

  // Plain Chrome user agent so Google sign-in does not refuse the embedded window.
  const ua = win.webContents.getUserAgent().replace(/\s*Electron\/\S+/, "").replace(/(like Gecko\)).*?(Chrome\/)/, "$1 $2");
  win.webContents.setUserAgent(ua);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isInternal(url)) return { action: "allow" };
    shell.openExternal(url); // WhatsApp, mail, maps… open in the system apps
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!isInternal(url) && !url.startsWith("file:")) {
      e.preventDefault();
      shell.openExternal(url);
    }
  });
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    if (isMain && code !== -3) win.loadFile(path.join(__dirname, "offline.html"), { hash: encodeURIComponent(url || APP_URL) });
  });

  win.loadURL(APP_URL);
}

const template = [
  {
    label: "عرض",
    submenu: [
      { role: "reload", label: "تحديث" },
      { role: "forceReload", label: "تحديث كامل" },
      { type: "separator" },
      { role: "zoomIn", label: "تكبير" },
      { role: "zoomOut", label: "تصغير" },
      { role: "resetZoom", label: "الحجم الأصلي" },
      { role: "togglefullscreen", label: "ملء الشاشة" },
      { type: "separator" },
      { role: "toggleDevTools", label: "أدوات المطور" },
    ],
  },
  { label: "طباعة", click: () => win && win.webContents.print() },
];

app.whenReady().then(() => {
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
  session.fromPartition("persist:vetcare").setPermissionRequestHandler((_wc, perm, cb) =>
    cb(["notifications", "clipboard-sanitized-write", "fullscreen"].includes(perm)),
  );
  createWindow();
});
app.on("second-instance", () => {
  if (win) {
    if (win.isMinimized()) win.restore();
    win.focus();
  }
});
app.on("window-all-closed", () => app.quit());
