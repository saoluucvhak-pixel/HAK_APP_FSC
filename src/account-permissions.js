'use strict';
// Company roles only. Installation management has a separate authorization scope.
const READ = new Set([
  'db:load', 'db:goiChot', 'db:kiemGoi', 'db:lichSuGoi', 'owners:list', 'owners:get',
  'lookup:audit', 'lookup:status', 'lookup:search', 'lookup:candidates', 'lookup:build',
  'lookup:chatLuong', 'lookup:summaryHd', 'lookup:buildHd', 'google:status',
  'data:status', 'settings:get', 'congty:thongBao', 'congty:doi', 'account:status'
]);
const ENTRY = new Set([
  'db:save', 'db:saveDelta', 'owners:remove', 'lot:remove',
  'print:html', 'phieucan:open', 'phieucan:nhung', 'lot:save', 'draft:read', 'draft:write', 'draft:remove', 'draft:archive', 'draft:bases', 'bk:truocSheets'
]);
const ADMIN = new Set([
  ...READ, ...ENTRY, 'account:disable', 'owners:purgeUnlisted',
  'import:preview', 'import:apply', 'backup:to', 'backup:saveAs', 'lot:open', 'lot:apply',
  'lookup:setSheet', 'lookup:sync', 'lookup:importExcel', 'lookup:confirmTabs', 'lookup:template',
  'lookup:cancelTabs', 'google:login', 'google:logout', 'settings:setRemind', 'settings:setAutoKeep',
  'settings:setAutoChuKy', 'settings:setBackupJson', 'settings:openBackupJson', 'settings:openBackup',
  'settings:setBackup2', 'settings:setBackup2Dir', 'settings:detectTargets', 'settings:setBackup',
  'settings:setData', 'data:retry', 'data:pickOther', 'data:useDefault', 'bk:list', 'bk:verify',
  'bk:preview', 'restore:pick', 'bk:restore', 'bk:readJson', 'bk:delete', 'bk:inspectDetail',
  'bk:restoreOwner', 'bk:restoreForest', 'bk:autoNow', 'app:openData'
]);
function allows(role, channel) {
  if (role === 'admin') return ADMIN.has(channel);
  if (role === 'entry') return READ.has(channel) || ENTRY.has(channel);
  if (role === 'view') return READ.has(channel);
  return false;
}
module.exports = {allows};
