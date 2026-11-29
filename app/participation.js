export const deviceModes = {
  shared: { title: '共用手机或平板', icon: 'users', description: '家长使用主 App，邀请孩子短暂参与选择与反馈。' },
  watch: { title: '孩子有电话手表', icon: 'watch', description: '先记录设备信息；当前仍通过共用设备或家长转述参与。手表尚未接入。' },
  independent: { title: '孩子可独立使用设备', icon: 'tablet', description: '可打开完整的孩子界面。本版本只在当前设备保存，不跨设备同步。' }
};
export const recordSources = {
  child_direct: '孩子直接填写',
  child_shared: '孩子在共用屏幕上选择',
  parent_relay: '孩子口述 · 家长转述',
  parent_observation: '家长观察 · 未经孩子确认',
  parent_self: '家长自己的记录',
  legacy_child: '孩子端旧记录 · 来源未细分'
};
export function sourceKind(entry) { return entry?.sourceKind || (entry?.role === 'parent' ? 'parent_self' : 'legacy_child'); }
export function sourceLabel(entry) { return recordSources[sourceKind(entry)] || '来源待核对'; }
export function latestObservation(state, date) { return [...(state.childObservations || [])].reverse().find(entry => entry.date === date) || null; }
export function elapsedLabel(session) { return session.elapsedKnown === false ? '未记录用时' : `${Math.floor(session.elapsedMs / 60000)} 分钟${session.channel === 'offline' ? '估计用时' : '计时'}`; }
