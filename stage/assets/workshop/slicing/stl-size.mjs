// Size of an STL (binary or text) in mm: [x, y, z]. Null when it can't be read.
export function stlSize(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(buf);
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const add = (x, y, z) => { const v = [x, y, z]; for (let k = 0; k < 3; k++) { if (v[k] < mn[k]) mn[k] = v[k]; if (v[k] > mx[k]) mx[k] = v[k]; } };
  if (u8.length >= 84) {
    const n = dv.getUint32(80, true);
    if (84 + n * 50 === u8.length) {
      for (let i = 0; i < n; i++) { const o = 84 + i * 50 + 12; for (let v = 0; v < 3; v++) add(dv.getFloat32(o + v * 12, true), dv.getFloat32(o + v * 12 + 4, true), dv.getFloat32(o + v * 12 + 8, true)); }
      return mx[0] > mn[0] ? mx.map((m, k) => m - mn[k]) : null;
    }
  }
  const text = new TextDecoder().decode(u8.subarray(0, Math.min(u8.length, 60e6)));
  for (const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) add(+m[1], +m[2], +m[3]);
  return mx[0] > mn[0] ? mx.map((m, k) => m - mn[k]) : null;
}
