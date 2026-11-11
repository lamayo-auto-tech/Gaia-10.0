import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

test("runtime preparation reuses verified files without replacing loaded libraries and rejects drift", () => {
  const result = spawnSync(
    process.platform === "win32" ? "python" : "python3",
    [
      "-B",
      "-c",
      String.raw`
import importlib.util, tempfile, pathlib, mmap
spec = importlib.util.spec_from_file_location('gaia_extract', 'desktop/extract-assets.py')
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
with tempfile.TemporaryDirectory() as root:
    m.DOWNLOADS = pathlib.Path(root)
    source = m.DOWNLOADS / 'verified-archive'
    source.write_bytes(b'fixture artifact, no production runtime')
    destination = m.DOWNLOADS / 'runtime'
    calls = []
    def extract(stage):
        calls.append(1)
        (stage / 'library').write_bytes(b'loaded fixture bytes')
    m.prepare(destination, [source], extract)
    library = destination / 'library'
    before = library.stat()
    with library.open('rb') as handle:
        with mmap.mmap(handle.fileno(), 0, access=mmap.ACCESS_READ) as mapped:
            m.prepare(destination, [source], extract)
            assert mapped[:] == b'loaded fixture bytes'
    assert len(calls) == 1
    assert library.stat().st_mtime_ns == before.st_mtime_ns
    assert library.stat().st_ino == before.st_ino
    library.write_bytes(b'tampered')
    try:
        m.prepare(destination, [source], extract)
        raise AssertionError('accepted drift')
    except RuntimeError as error:
        assert str(error) == 'DESKTOP_RUNTIME_CHANGED_RESTART_REQUIRED'
    assert library.read_bytes() == b'tampered'
    legacy = m.DOWNLOADS / 'legacy'
    legacy.mkdir()
    extract(legacy)
    before = (legacy / 'library').stat()
    m.prepare(legacy, [source], extract)
    assert (legacy / 'library').stat().st_mtime_ns == before.st_mtime_ns
    assert (legacy / m.MARKER).is_file()
    unsafe = m.DOWNLOADS / 'unsafe'
    unsafe.mkdir()
    (unsafe / 'user-file').write_bytes(b'preserve')
    try:
        m.prepare(unsafe, [source], extract)
        raise AssertionError('overwrote existing files')
    except RuntimeError:
        pass
    assert (unsafe / 'user-file').read_bytes() == b'preserve'
`,
    ],
    { encoding: "utf8", timeout: 30000 }
  );
  assert.equal(result.status, 0, result.stderr);
});
