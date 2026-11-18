import { appearanceStore, trustedAppearanceSender } from "./appearance.mjs";
import { guestWalletSessionStore } from "./guest-wallet-session.mjs";
import { externalHelpUrl, openExternalHelp } from "../shared/external-help.mjs";
import { languageStore } from "./language.mjs";
import { translate } from "../shared/languages.mjs";
import { checkGaiaRelease } from "./update-checker.mjs";
import {
  app,
  BrowserWindow,
  dialog,
  safeStorage,
  session,
  net,
  shell,
  clipboard,
  ipcMain,
  Notification,
} from "electron";
import { safeStartupDiagnostic, startupGuidance } from "./native-process.mjs";
import { writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, isAbsolute } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
const directory = fileURLToPath(new URL(".", import.meta.url));
const candidate = existsSync(join(directory,"candidate.marker"));
// Only PicPay-hosted checkout pages may leave the GAIA payment screen.
function trustedPicPayCheckoutUrl(raw) {
  if (typeof raw !== "string" || raw.length > 4096) return false;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" &&
      u.hostname === "app.picpay.com" &&
      u.port === "" && !u.username && !u.password && !u.hash &&
      u.pathname.startsWith("/checkout/");
  } catch { return false; }
}
// Both evaluation and commercial Windows builds enforce the same Free/Premium
// server boundary; a renderer-only toggle never authorizes paid operations.
process.env.GAIA_DESKTOP_FREEMIUM_ENABLED="true";
app.setName(candidate ? "GAIA Candidate" : "GAIA");

app.disableHardwareAcceleration();
const profile = app.commandLine.getSwitchValue("user-data-dir");
if (profile) {
  if (!isAbsolute(profile)) throw new Error("DESKTOP_PROFILE_PATH_INVALID");
  app.setPath("userData", profile);
} else if (candidate) {
  // The candidate never touches the stable Windows profile by default.
  app.setPath("userData", join(app.getPath("appData"),"GAIA Candidate"));
}
app.setAppUserModelId(candidate ? "br.gaia.desktop.candidate" : "br.gaia.desktop");
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let window;
  let services;
  let allowedOrigin;
  let quitting = false;
  let startup;
  let startupStage = "unknown";
  let language = "pt-BR";
  let lastNotifiedVersion = "";
  let updateCheckFlight;
  let updateTimer;
  async function runUpdateCheck() {
    if(updateCheckFlight)return updateCheckFlight;
    updateCheckFlight = (async () => {
      let result;
      try {
        result = await checkGaiaRelease({currentVersion:app.getVersion(),fetchImpl:net.fetch});
      } catch {
        result = {status:"unavailable",currentVersion:app.getVersion()};
      }
      if(result.status==="available" && result.version!==lastNotifiedVersion) {
        lastNotifiedVersion=result.version;
        if(window && !window.isDestroyed())
          window.webContents.send("gaia:update:available",result);
        try {
          if(Notification.isSupported())
            new Notification({title:"Atualização do GAIA disponível",
              body:"Uma nova versão verificada do GAIA está disponível: "+result.version}).show();
        } catch { /* OS notifications are optional. The in-app notice remains. */ }
      }
      return result;
    })();
    try{return await updateCheckFlight;}finally{updateCheckFlight=null;}
  }

  app.on("second-instance", () => {
    if (window) {
      if (window.isMinimized()) window.restore();
      window.focus();
    }
  });
  app.on("web-contents-created", (_event, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      // Never embed payment in Electron. Only allow the PicPay hosted
      // checkout to open in the OS browser; all other URLs remain blocked.
      const approvedPicPayCheckout = trustedPicPayCheckoutUrl(url);
      if (approvedPicPayCheckout)
        void shell.openExternal(url).catch(() => {
          if (window && !window.isDestroyed())
            void dialog.showMessageBox(window, {
              type: "error",
              title: "GAIA",
              message: translate("Não foi possível abrir o navegador.", language),
            });
        });
      else if (externalHelpUrl(url))
        void openExternalHelp(url, target => shell.openExternal(target)).then(
          opened => {
            if (!opened && window && !window.isDestroyed())
              void dialog.showMessageBox(window, {
                type: "error",
                title: "GAIA",
                message: translate(
                  "Não foi possível abrir o navegador.",
                  language
                ),
                detail: translate(
                  "Copie o endereço do link e abra-o no seu navegador.",
                  language
                ),
              });
          }
        );
      return { action: "deny" };
    });
    contents.on("will-attach-webview", event => event.preventDefault());
    contents.on("will-navigate", (event, url) => {
      try {
        if (!allowedOrigin || new URL(url).origin !== allowedOrigin)
          event.preventDefault();
      } catch {
        event.preventDefault();
      }
    });
  });
  app.whenReady().then(() => {
    const languages = languageStore(app.getPath("userData"));
    app.setAboutPanelOptions({
      applicationName: "GAIA",
      applicationVersion: app.getVersion(),
      authors: ["David Cruner"],
      copyright:
        "Criado por David Cruner. Componentes de terceiros sob suas próprias licenças.",
    });

    const preferences = appearanceStore(app.getPath("userData"));
    const guestWalletSession = guestWalletSessionStore(app.getPath("userData"),{
      encrypt: text => safeStorage.encryptString(text),
      decrypt: data => safeStorage.decryptString(data)
    });
    ipcMain.handle("gaia:appearance:read", event =>
      trustedAppearanceSender(event, window, allowedOrigin)
        ? preferences.read()
        : null
    );
    ipcMain.handle("gaia:appearance:write", (event, value) => {
      if (!trustedAppearanceSender(event, window, allowedOrigin))
        throw new Error("DESKTOP_APPEARANCE_NOT_ALLOWED");
      return preferences.write(value);
    });
    ipcMain.handle("gaia:language:read", event =>
      trustedAppearanceSender(event, window, allowedOrigin)
        ? languages.read()
        : null
    );
    ipcMain.handle("gaia:language:write", async (event, value) => {
      if (!trustedAppearanceSender(event, window, allowedOrigin))
        throw new Error("DESKTOP_LANGUAGE_NOT_ALLOWED");
      await languages.write(value);
      language = value;
      return true;
    });
    // Only the trusted main frame can read/write its Windows DPAPI-encrypted
    // guest refresh session. No generic filesystem or encryption bridge.
    ipcMain.handle("gaia:guest-wallet:read", event =>
      trustedAppearanceSender(event,window,allowedOrigin)
        ? guestWalletSession.read()
        : null
    );
    ipcMain.handle("gaia:guest-wallet:write", (event,token) => {
      if(!trustedAppearanceSender(event,window,allowedOrigin))
        throw new Error("GAIA_GUEST_SENDER_NOT_ALLOWED");
      return guestWalletSession.write(token);
    });
    ipcMain.handle("gaia:guest-wallet:clear", event => {
      if(!trustedAppearanceSender(event,window,allowedOrigin))
        throw new Error("GAIA_GUEST_SENDER_NOT_ALLOWED");
      return guestWalletSession.clear();
    });
    // Open checkout after the asynchronous PicPay response using the OS
    // browser directly. Renderer popups can be blocked outside a click event.
    // This narrow IPC refuses arbitrary URLs, local files and untrusted frames.
    ipcMain.handle("gaia:guest-wallet:open-checkout", async (event, url) => {
      if(!trustedAppearanceSender(event,window,allowedOrigin))
        throw new Error("GAIA_GUEST_SENDER_NOT_ALLOWED");
      if(!trustedPicPayCheckoutUrl(url))
        throw new Error("GAIA_GUEST_CHECKOUT_URL_INVALID");
      await shell.openExternal(url);
      return true;
    });
    ipcMain.handle("gaia:update:check", event => {
      if(!trustedAppearanceSender(event,window,allowedOrigin))
        throw new Error("DESKTOP_UPDATE_NOT_ALLOWED");
      return runUpdateCheck();
    });
    session.defaultSession.setPermissionRequestHandler(
      (contents, permission, callback, details) => {
        let trusted = false;
        try {
          trusted =
            Boolean(allowedOrigin) &&
            new URL(contents.getURL()).origin === allowedOrigin &&
            new URL(details.requestingUrl ?? contents.getURL()).origin ===
              allowedOrigin;
        } catch {
          /* Deny invalid origins. */
        }
        callback(
          trusted &&
            permission === "media" &&
            details.mediaTypes?.length === 1 &&
            details.mediaTypes[0] === "audio"
        );
      }
    );
    session.defaultSession.setPermissionCheckHandler(
      (contents, permission, origin, details) => {
        let trusted = false;
        try {
          trusted =
            Boolean(allowedOrigin) &&
            new URL(contents?.getURL() ?? "").origin === allowedOrigin &&
            new URL(origin).origin === allowedOrigin;
        } catch {
          /* Deny invalid origins. */
        }
        return (
          trusted && permission === "media" && details.mediaType === "audio"
        );
      }
    );
    window = new BrowserWindow({
      title: "GAIA",
      icon: join(directory, "branding", "gaia.png"),
      width: 1100,
      height: 760,
      minWidth: 720,
      minHeight: 560,
      autoHideMenuBar: true,
      backgroundColor: "#080b17",
      webPreferences: {
        preload: join(directory, "preload.cjs"),
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
        devTools: false,
        webSecurity: true,
        allowRunningInsecureContent: false,
      },
    });
    window.on("page-title-updated", event => event.preventDefault());
    window.removeMenu();
    startup = (async () => {
      startupStage = "preferences";
      language = (await languages.read()) ?? "pt-BR";
      startupStage = "loading_view";
      await window.loadFile(join(directory, "loading.html"));
      startupStage = "secure_storage";
      if (
        !safeStorage.isEncryptionAvailable() ||
        (process.platform === "linux" &&
          safeStorage.getSelectedStorageBackend() === "basic_text")
      )
        throw new Error("DESKTOP_SECURE_STORAGE_UNAVAILABLE");
      startupStage = "backend_import";
      const root = app.getAppPath();
      process.chdir(root);
      const { startDesktop } = await import(
        pathToFileURL(join(directory, "service.mjs")).href
      );
      services = await startDesktop({
        onStage: stage => { startupStage = stage; },
        dataRoot: app.getPath("userData"),
        postgresRoot: join(process.resourcesPath, "postgres"),
        postgresToolsRoot: join(process.resourcesPath, "postgres-tools"),
        transport: (url, init) => net.fetch(url, init),
        staticRoot: join(root, "dist", "public"),
        secretStore: {
          encrypt: value => safeStorage.encryptString(value),
          decrypt: value => safeStorage.decryptString(value),
        },
      });
      startupStage = "interface_loading";
      allowedOrigin = services.origin;
      session.defaultSession.webRequest.onBeforeSendHeaders(
        { urls: [allowedOrigin + "/api/v1/auth/register"] },
        (details, callback) => {
          const headers = { ...details.requestHeaders };
          delete headers["X-Gaia-Bootstrap-Token"];
          if (
            services.bootstrapToken &&
            details.method === "POST" &&
            details.webContentsId === window.webContents.id &&
            details.url === allowedOrigin + "/api/v1/auth/register"
          )
            headers["X-Gaia-Bootstrap-Token"] = services.bootstrapToken;
          callback({ requestHeaders: headers });
        }
      );
      if (!quitting) await window.loadURL(allowedOrigin);
      startupStage = "ready";
      if(!quitting) {
        void runUpdateCheck();
        updateTimer=setInterval(() => {if(!quitting)void runUpdateCheck();},6*60*60*1000);
        updateTimer.unref?.();
      }
    })().catch(async error => {
      const report = safeStartupDiagnostic(error, app.getVersion(), process.platform, process.arch, startupStage);
      const diagnostic = JSON.stringify(report, null, 2);
      await writeFile(
        join(app.getPath("userData"), "diagnostico-inicializacao.json"),
        diagnostic + "\n",
        { mode: 0o600 }
      ).catch(() => {});
      if (!quitting) {
        const result = await dialog.showMessageBox(window, {
          type: "error",
          title: "GAIA",
          message: "Não foi possível abrir o GAIA",
          detail: startupGuidance(report),
          buttons: ["Copiar diagnóstico", "Fechar"],
          defaultId: 1,
          cancelId: 1,
          noLink: true,
        });
        if (result.response === 0) clipboard.writeText(diagnostic);
      }
      app.quit();
    });
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", event => {
    if (quitting) return;
    event.preventDefault();
    quitting = true;
    if(updateTimer)clearInterval(updateTimer);
    void (async () => {
      await startup;
      if (services) {
        try {
          await services.stop();
        } catch {
          dialog.showErrorBox(
            "GAIA",
            "O encerramento do banco não foi confirmado. Os dados foram mantidos; aguarde antes de abrir novamente."
          );
        }
      }
      app.exit(0);
    })();
  });
}
