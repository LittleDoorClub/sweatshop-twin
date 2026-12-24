// Build 19 phone link: the link host keeps 3D models and saved print replays as uploaded files,
// so requests for those paths are pointed at the uploaded copies. Local and Cloudflare hosts (workers.dev, pages.dev) serve the files themselves.
(() => {
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || /(workers|pages)\.dev$/.test(location.hostname)) return;
  const FILES = {
 "assets/felt-roll.glb": "3fe68b89f71b1d68457275a5e62261a6",
 "corner-shelves/corner_shelves.glb": "de48d8c7fc19fd1bc4041b2556c287d8",
 "assets/paint-area/paint_area.glb": "f65add443e1894120b042d6d1b9647c9",
 "exterior/building_exterior.glb": "d708a124acbd2ba4a8f644fdbb3d5828",
 "assets/graboid-solid-cozy-backing.glb": "5484d9c5b7e88a78bd0f7fdd4def0f4b",
 "batch-jobs/backings-batch.f32.gz": "4baac1dbba038211536b73516c7db464",
 "batch-jobs/frames-batch.f32.gz": "ae8f7c37c51a489d7c6951e9274b142e",
 "batch-jobs/sculptures-batch.f32.gz": "17b215ab403b992f9f4b1e89c8d33968",
 "jobs/a1.f32.gz": "52a54b1144ea2a179b44405144be5bfa",
 "gabe-jobs/graboid-keyhole-r2.f32.gz": "d7d0a910c59f15275f0840b5c22346b6",
 "jobs/a2l.f32.gz": "d98b6bcbec66427b1274ed8f97ed8b7d",
 "jobs/godzilla2.f32.gz": "c0b88cf016dff9eb891e1810b337f539",
 "logos/bones.glb": "503ad1d3096caefce6832c482d17b47b",
 "logos/hawk.glb": "6d5fcbcdf8142296fffb9702045ba03f",
 "logos/vampire.glb": "ad9865f8cfaa5c4643f91f4d2782ff2f",
 "logos/werewolf.glb": "03af49cf9dabf4054a0262f64bf84788",
 "rehearsal/assets/M020.glb": "234e03b216158e95d4b666696315543b",
 "rehearsal/assets/M021.glb": "05564a58c7394752967d43daf9d97e62",
 "rehearsal/assets/M055.glb": "a3a7026082c8a0ec87cd9c33344b46d7",
 "rehearsal/assets/graboid-keyed-exact.glb": "6038c8bf5e774b570d94a32dd707313a",
 "wall-models/wall-02.glb": "b0dc8c0483f9bbdd19cd05b796fa0c56",
 "wall-models/wall-03.glb": "7bb97ab4ec26a2f439f8df83fc0b47fc",
 "wall-models/wall-04.glb": "d203229d291a1d253e24072c1f8902f3",
 "wall-models/wall-05.glb": "73cc5bd03f5f04bfe88e1d93dbe54943",
 "wall-models/wall-06.glb": "90738b1147f5bfd1c5ec1c8466536f70",
 "wall-models/wall-10.glb": "e7f4581218760d264fd18371e36c15a2",
 "wall-models/wall-11.glb": "316fd2645aaf3aa52b6247a5f0e7a50c",
 "wall-models/wall-12.glb": "afce63ea17f1c813fed1c889358b7dee",
 "wall-models/wall-13.glb": "95c2963c094c7ae637188831543be3c8",
 "wall-models/wall-14.glb": "901f61d9dc2303f62e5e609eb5da260d",
 "wall-models/wall-15.glb": "1007881f1e764dd817edec9b616f9bf9",
 "wall-models/wall-16.glb": "fb398c623c97888285373451bdbcfbc6",
 "wall-models/wall-17.glb": "4e9efd89cf03e4109bc4894f064edb3b",
 "wall-models/wall-18.glb": "42598251adb4c4723f164742bbca786f",
 "wall-models/wall-19.glb": "367852cd1e8e69487b5eb8b45a1ce135",
 "wall-models/wall-20.glb": "b34234dfe3c7dcb17d4f422c0ec744fa",
 "wall-models/wall-21.glb": "737e6c28ac9edc8ab5383f4bbb0fa7b1",
 "wall-models/wall-22.glb": "94e11ffebb26205e12e0be890932cec9",
 "wall-models/wall-23.glb": "abe6f400168220896f8726d464eb3dad",
 "wall-models/wall-24.glb": "3f69857f4d31c22d9288a1921bf06294",
 "wall-models/wall-25.glb": "5f27cc147592fd6e0a83720de392b3e4",
 "wall-models/wall-26.glb": "822c24f31c59f23bbd3ddf2f5a5e22f4",
 "wall-models/wall-27.glb": "7955bf3465a449a2bd4891f9de9f5314",
 "wall-models/wall-29.glb": "32c9a38df1aa30bbf41e39f084e931ab",
 "wall-models/wall-30.glb": "c7d58006a677c08112b0d0dbf713e3b8",
 "white-wall-models/M004.glb": "8b8b5f62ac7209adc13824a8f25f553c",
 "white-wall-models/M011.glb": "0837f67d3fc5f8da3213e7fabe6d4f6e",
 "white-wall-models/M016.glb": "23d06d9b21d33611c8235ecdf054d7c2",
 "white-wall-models/M026.glb": "be3957a79a98532dca6a71f5c5284626",
 "white-wall-models/M030.glb": "693b398f5d47570eb0e6dec896d3a175",
 "white-wall-models/M036.glb": "aaf1a91f2f4f96583ab39a171fb38d5f",
 "white-wall-models/M074.glb": "591a506492cc70a2b735fa7245cd0239",
 "white-wall-models/M099.glb": "43185ead5e51944521b7833d0da8817b",
 "white-wall-models/M102.glb": "83bdc5c7c1ae3c203202daf62200ba5f"
};
  const root = new URL('../', document.currentScript.src).href;
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    try {
      const href = typeof input === 'string' ? new URL(input, location.href).href : input instanceof URL ? input.href : input?.url;
      if (href && href.startsWith(root)) {
        const id = FILES[decodeURIComponent(href.slice(root.length).split(/[?#]/)[0])];
        if (id) return realFetch('/_blob/' + id);
      }
    } catch {}
    return realFetch(input, init);
  };
})();
