/* Worker nhận dạng chữ: nạp sẵn dữ liệu tiếng Việt từ file .js của trang (không cần tải file .gz),
   rồi chạy worker gốc của Tesseract.js. */
importScripts('../lang/vie-traineddata.js');
(function () {
  const b = atob(self.TESS_VIE_GZ_B64);
  const du = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) du[i] = b.charCodeAt(i);
  self.TESS_VIE_GZ_B64 = null;
  const goc = self.fetch.bind(self);
  self.fetch = (u, o) => String(u).includes('vie.traineddata')
    ? Promise.resolve(new Response(du.slice(0), { status: 200 }))
    : goc(u, o);
})();
importScripts('worker.min.js');
