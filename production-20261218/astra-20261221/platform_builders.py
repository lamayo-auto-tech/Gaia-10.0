"""Real platform builders 2026-12-22 (ordem David): Mobile=APK Android real
instalavel (assinatura debug, fora da loja), macOS=.app com binario Mach-O
universal real (sem assinatura Apple/notarizacao). Windows .exe segue worker
Azure. Nada de PWA disfarcada nem ZIP de codigo como entrega final."""
import os, pathlib, shutil, struct, subprocess, textwrap, zipfile

ROOT = pathlib.Path(os.environ.get("GAIA_BUILDERS", "/opt/gaia-builders"))

def _run(cmd, cwd=None, env=None):
    r = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=1800)
    if r.returncode != 0:
        raise RuntimeError(f"{cmd[0]} falhou: {(r.stderr or r.stdout)[-1500:]}")
    return r.stdout

def _ensure_jdk():
    jdk = ROOT / "jdk"
    if (jdk / "bin/java").exists():
        return jdk
    ROOT.mkdir(parents=True, exist_ok=True)
    tgz = ROOT / "jdk.tgz"
    _run(["curl", "-fsSL", "-o", str(tgz),
          "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse"])
    tmp = ROOT / "jdk-tmp"; tmp.mkdir(exist_ok=True)
    _run(["tar", "-xzf", str(tgz), "-C", str(tmp)])
    inner = next(tmp.iterdir()); shutil.move(str(inner), str(jdk)); tgz.unlink()
    return jdk

def _ensure_android(jdk):
    sdk = ROOT / "android-sdk"
    bt = sdk / "build-tools/34.0.0"
    if (bt / "aapt2").exists() and (sdk / "platforms/android-34/android.jar").exists():
        return sdk
    ROOT.mkdir(parents=True, exist_ok=True)
    z = ROOT / "cmdtools.zip"
    _run(["curl", "-fsSL", "-o", str(z),
          "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip"])
    dest = sdk / "cmdline-tools/latest"; dest.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(z) as f:
        for n in f.namelist():
            if n.startswith("cmdline-tools/"):
                target = dest / n[len("cmdline-tools/"):]
                if n.endswith("/"):
                    target.mkdir(parents=True, exist_ok=True)
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(f.read(n))
    for p in dest.rglob("*"):
        if p.is_file():
            p.chmod(0o755)
    z.unlink()
    env = dict(os.environ, JAVA_HOME=str(jdk), ANDROID_SDK_ROOT=str(sdk),
               PATH=f"{jdk}/bin:{os.environ['PATH']}")
    sdkm = str(dest / "bin/sdkmanager")
    subprocess.run([sdkm, "--sdk_root=" + str(sdk), "--licenses"],
                   input="y\n" * 20, capture_output=True, text=True, env=env, timeout=600)
    _run([sdkm, "--sdk_root=" + str(sdk), "platform-tools",
          "platforms;android-34", "build-tools;34.0.0"], env=env)
    return sdk

def build_apk(html: str, app_name: str, out_dir: pathlib.Path) -> pathlib.Path:
    jdk = _ensure_jdk(); sdk = _ensure_android(jdk)
    bt = sdk / "build-tools/34.0.0"; jar = sdk / "platforms/android-34/android.jar"
    work = out_dir / "_apkbuild"; shutil.rmtree(work, ignore_errors=True)
    (work / "src/com/gaia/app").mkdir(parents=True)
    (work / "assets").mkdir(); (work / "res/values").mkdir(parents=True)
    (work / "assets/index.html").write_text(html, encoding="utf-8")
    safe = "".join(c for c in app_name if c.isalnum() or c in " -_")[:40] or "Gaia App"
    (work / "res/values/strings.xml").write_text(
        f'<resources><string name="app_name">{safe}</string></resources>')
    (work / "AndroidManifest.xml").write_text(textwrap.dedent('''\
        <?xml version="1.0" encoding="utf-8"?>
        <manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.gaia.app">
          <uses-permission android:name="android.permission.INTERNET"/>
          <application android:label="@string/app_name" android:usesCleartextTraffic="true">
            <activity android:name=".MainActivity" android:exported="true"
              android:configChanges="orientation|screenSize|keyboardHidden">
              <intent-filter><action android:name="android.intent.action.MAIN"/>
              <category android:name="android.intent.category.LAUNCHER"/></intent-filter>
            </activity>
          </application>
        </manifest>'''))
    (work / "src/com/gaia/app/MainActivity.java").write_text(textwrap.dedent('''\
        package com.gaia.app;
        import android.app.Activity; import android.os.Bundle;
        import android.webkit.WebSettings; import android.webkit.WebView;
        public class MainActivity extends Activity {
          private WebView web;
          protected void onCreate(Bundle b) { super.onCreate(b);
            web = new WebView(this); WebSettings s = web.getSettings();
            s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true);
            s.setAllowFileAccess(true);
            web.loadUrl("file:///android_asset/index.html");
            setContentView(web); }
          public void onBackPressed() {
            if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed(); }
        }'''))
    env = dict(os.environ, JAVA_HOME=str(jdk), PATH=f"{jdk}/bin:{os.environ['PATH']}")
    _run([str(bt / "aapt2"), "compile", "--dir", str(work / "res"), "-o", str(work / "res.zip")], env=env)
    _run([str(bt / "aapt2"), "link", "-o", str(work / "base.apk"), "-I", str(jar),
          "--manifest", str(work / "AndroidManifest.xml"), "-A", str(work / "assets"),
          str(work / "res.zip")], env=env)
    (work / "classes").mkdir()
    _run([str(jdk / "bin/javac"), "-source", "8", "-target", "8", "-cp", str(jar),
          "-d", str(work / "classes"), str(work / "src/com/gaia/app/MainActivity.java")], env=env)
    _run([str(bt / "d8"), "--lib", str(jar), "--output", str(work),
          str(work / "classes/com/gaia/app/MainActivity.class")], env=env)
    with zipfile.ZipFile(work / "base.apk", "a") as z:
        z.write(work / "classes.dex", "classes.dex")
    _run([str(bt / "zipalign"), "-f", "4", str(work / "base.apk"), str(work / "aligned.apk")], env=env)
    ks = ROOT / "gaia-debug.keystore"
    if not ks.exists():
        _run([str(jdk / "bin/keytool"), "-genkeypair", "-keystore", str(ks),
              "-alias", "gaia", "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000",
              "-storepass", "gaia1234", "-keypass", "gaia1234", "-dname", "CN=Gaia Nemesis"], env=env)
    apk = out_dir / (safe.replace(" ", "-") + ".apk")
    _run([str(bt / "apksigner"), "sign", "--ks", str(ks), "--ks-pass", "pass:gaia1234",
          "--key-pass", "pass:gaia1234", "--out", str(apk), str(work / "aligned.apk")], env=env)
    _run([str(bt / "apksigner"), "verify", str(apk)], env=env)
    shutil.rmtree(work, ignore_errors=True)
    return apk

def _ensure_go():
    go = ROOT / "go/bin/go"
    if go.exists():
        return go
    ROOT.mkdir(parents=True, exist_ok=True)
    tgz = ROOT / "go.tgz"
    _run(["curl", "-fsSL", "-o", str(tgz), "https://go.dev/dl/go1.23.4.linux-amd64.tar.gz"])
    _run(["tar", "-xzf", str(tgz), "-C", str(ROOT)]); tgz.unlink()
    return go

def _fat_macho(binaries):
    # binaries: list of (cputype, cpusubtype, bytes) -> universal Mach-O
    align = 14  # 2^14
    header_size = 8 + 20 * len(binaries)
    offset = (header_size + (1 << align) - 1) // (1 << align) * (1 << align)
    out = bytearray(); out += struct.pack(">II", 0xCAFEBABE, len(binaries))
    chunks = []
    for cputype, subtype, data in binaries:
        out += struct.pack(">IIIII", cputype, subtype, offset, len(data), align)
        chunks.append((offset, data)); offset += (len(data) + (1 << align) - 1) // (1 << align) * (1 << align)
    for off, data in chunks:
        out += b"\x00" * (off - len(out)); out += data
    return bytes(out)

def build_macos_app(html: str, app_name: str, out_dir: pathlib.Path) -> pathlib.Path:
    go = _ensure_go()
    safe = "".join(c for c in app_name if c.isalnum() or c in " -_")[:40] or "Gaia App"
    work = out_dir / "_macbuild"; shutil.rmtree(work, ignore_errors=True)
    work.mkdir(parents=True)
    (work / "index.html").write_text(html, encoding="utf-8")
    (work / "main.go").write_text(textwrap.dedent('''\
        package main
        import (_ "embed"; "fmt"; "net"; "net/http"; "os/exec"; "time")
        //go:embed index.html
        var page []byte
        func main() {
          ln, err := net.Listen("tcp", "127.0.0.1:0"); if err != nil { panic(err) }
          http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
            w.Header().Set("Content-Type", "text/html; charset=utf-8"); w.Write(page) })
          url := fmt.Sprintf("http://%s/", ln.Addr().String())
          go func() { time.Sleep(300 * time.Millisecond); exec.Command("open", url).Start() }()
          http.Serve(ln, nil)
        }'''))
    (work / "go.mod").write_text("module gaiaapp\n\ngo 1.23\n")
    bins = []
    for arch, cputype in (("arm64", 0x0100000C), ("amd64", 0x01000007)):
        out = work / f"bin-{arch}"
        env = dict(os.environ, GOOS="darwin", GOARCH=arch, CGO_ENABLED="0",
                   GOCACHE=str(ROOT / "gocache"), GOPATH=str(ROOT / "gopath"), HOME=str(ROOT))
        _run([str(go), "build", "-trimpath", "-ldflags=-s -w", "-o", str(out), "."], cwd=work, env=env)
        bins.append((cputype, 0, out.read_bytes()))
    app = out_dir / (safe + ".app")
    shutil.rmtree(app, ignore_errors=True)
    macos = app / "Contents/MacOS"; macos.mkdir(parents=True)
    exe = macos / safe.replace(" ", "")
    exe.write_bytes(_fat_macho(bins)); exe.chmod(0o755)
    (app / "Contents/Info.plist").write_text(textwrap.dedent(f'''\
        <?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
        <plist version="1.0"><dict>
        <key>CFBundleName</key><string>{safe}</string>
        <key>CFBundleDisplayName</key><string>{safe}</string>
        <key>CFBundleIdentifier</key><string>com.gaia.app</string>
        <key>CFBundleVersion</key><string>1.0</string>
        <key>CFBundleShortVersionString</key><string>1.0</string>
        <key>CFBundleExecutable</key><string>{exe.name}</string>
        <key>CFBundlePackageType</key><string>APPL</string>
        <key>LSMinimumSystemVersion</key><string>11.0</string>
        </dict></plist>'''))
    shutil.rmtree(work, ignore_errors=True)
    return app
