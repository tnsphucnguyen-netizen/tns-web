// Giới hạn lượt gọi dịch vụ công cộng (OSM/Photon/FOSSGIS: tối đa 1 lượt/giây): mỗi lần gọi `await luot()` sẽ chờ đủ khoảng cách.
export function taoGioiHan(khoangMs = 1000, bayGio = Date.now, cho = ms => new Promise(r => setTimeout(r, ms))) {
  let xong = Promise.resolve(), lanCuoi = -Infinity;
  return () => {
    const luot = xong.then(async () => {
      const doi = lanCuoi + khoangMs - bayGio();
      if (doi > 0) await cho(doi);
      lanCuoi = bayGio();
    });
    xong = luot.catch(() => {});
    return luot;
  };
}
