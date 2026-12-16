/* 从「最近」再打开修图时，判断材料地址能不能读，并把原生交来的字节还原成图片。
 * 相册说明（「相册 · …」）不是地址。content / file / 绝对路径才是。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.PhotoRecent = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function recentLocationKind(value) {
    const v = String(value == null ? '' : value).trim();
    if (!v) return 'empty';
    if (v.indexOf('content:') === 0 || v.indexOf('file:') === 0 || v.charAt(0) === '/') return 'readable';
    return 'label';
  }

  function decodeRecentPayload(raw) {
    if (typeof raw !== 'string' || !raw) return null;
    let data;
    try { data = JSON.parse(raw); } catch (e) { return null; }
    if (!data || typeof data.b64 !== 'string' || !data.b64) return null;
    let binary;
    try { binary = atob(data.b64); } catch (e) { return null; }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i) & 255;
    const name = typeof data.name === 'string' && data.name ? data.name : '最近的图片';
    return { name: name, bytes: bytes, path: name };
  }

  return { recentLocationKind: recentLocationKind, decodeRecentPayload: decodeRecentPayload };
});
