import { energyLabels, parentMoodLabels, issueLabels, supportLabels, latestDaily, suggestPlan, planInputKey, taskVersion } from './planning.js';
import { deviceModes, sourceLabel } from './participation.js';

export const STORE_KEY = 'littletree-mobile-family-v1';
export const VIEW_KEY = 'littletree-mobile-view-v1';
export const localDay = (clock = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(clock));
export const newId = () => crypto.randomUUID();
export const moodLabels = { ready: '准备好了', okay: '平平常常', tired: '有点累', worried: '有点担心', unknown: '暂时不想说' };
export const helpLabels = { unclear: '题目没读懂', first: '不知道先做哪一步', tired: '想休息一下', materials: '缺少材料', change: '想调整计划' };
export const habits = [
  { id: 'start', icon: 'sunrise', title: '自己开始', description: '选一件小事，迈出第一步。', student: '开始前选好任务，把需要的东西准备好。', parent: '提前准备环境，按约定提醒一次，留给孩子开始的空间。', prompt: '这次是什么帮助你开始的？' },
  { id: 'help', icon: 'hand-heart', title: '清楚地求助', description: '说出哪里难，也是一种进步。', student: '先说“我试过什么”，再说“卡在哪一步”。', parent: '先问具体困难，再一起找下一步；不急着替孩子完成。', prompt: '这次你把困难说清楚了吗？' },
  { id: 'check', icon: 'list-checks', title: '做完看一看', description: '给自己的努力一个小检查。', student: '结束前，选一个地方再检查一次。', parent: '关注孩子用了什么检查方法，而不只看有没有错误。', prompt: '你检查了哪里？发现了什么？' }
];
const text = (value, max, label) => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`${label}请填写 1–${max} 个字`);
  return value.trim();
};
const optional = (value, max = 600) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const isDay = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && Number.isFinite(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
const isTime = value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '');

export function createFamily(clock = Date.now(), demo = true) {
  const date = localDay(clock);
  return {
    version: 1,
    demo,
    family: { name: demo ? '林间小家' : '我的小家', child: demo ? '小满' : '小朋友', grade: '小学三年级', parent: demo ? '妈妈' : '家长', agreement: '先听一听，再一起想办法', deviceMode: 'shared', watchModel: '' },
    habit: { id: 'start', proposed: null, activeSince: date },
    tasks: demo ? [
      { id: 'sample-reading', title: '读几页喜欢的书', subject: '阅读', date, time: '17:30', minutes: 10, firstStep: '选一本书，翻到想读的一页', state: 'ready', createdBy: 'family', createdAt: clock, note: '虚构示例，可自由调整', reminders: [] },
      { id: 'sample-math', title: '试着完成一道应用题', subject: '数学', date, time: '18:10', minutes: 15, firstStep: '读一遍题目，圈出题目在问什么', state: 'ready', createdBy: 'family', createdAt: clock, note: '虚构示例，可自由调整', reminders: [] },
      { id: 'sample-bag', title: '准备明天的小书包', subject: '生活', date, time: '20:00', minutes: 5, firstStep: '拿出明天的课表', state: 'proposed', createdBy: 'parent', createdAt: clock, note: '这项提议等你同意后再开始', reminders: [] }
    ] : [],
    sessions: [],
    checkins: [],
    support: [],
    parentNotes: [],
    reviews: [],
    messages: [],
    dailyEntries: [],
    actionPlans: [],
    childObservations: [],
    updatedAt: clock
  };
}

export function validateStored(value) {
  if (!value || value.version !== 1 || !value.family || typeof value.family.child !== 'string' || !value.habit) throw new Error('家庭数据格式无法识别');
  for (const key of ['tasks', 'sessions', 'checkins', 'support', 'parentNotes', 'reviews', 'messages']) {
    if (!Array.isArray(value[key]) || value[key].length > 10000) throw new Error('家庭记录格式异常');
  }
  for (const task of value.tasks) {
    if (!task || typeof task.id !== 'string' || typeof task.title !== 'string' || !isDay(task.date) || !['proposed', 'ready', 'done', 'declined', 'archived'].includes(task.state)) throw new Error('计划记录格式异常');
  }
  for (const key of ['dailyEntries', 'actionPlans', 'childObservations']) {
    if (value[key] === undefined) value[key] = [];
    if (!Array.isArray(value[key]) || value[key].length > 10000) throw new Error('成长方案记录格式异常');
  }
  if (!value.family.deviceMode) value.family.deviceMode = 'shared';
  if (!deviceModes[value.family.deviceMode]) throw new Error('家庭设备模式无法识别');
  if (value.family.watchModel === undefined) value.family.watchModel = '';
  return value;
}

function appendChildDaily(state, input, clock, source) {
  if (!moodLabels[input.mood] || !energyLabels[input.energy] || !issueLabels[input.issue]) throw new Error('请选择心情、精力和当前困难，也可以选择暂不确定');
  const date = localDay(clock);
  const previous = latestDaily(state, 'student', date);
  const minutes = input.minutes === '' || input.minutes == null ? null : Number(input.minutes);
  if (minutes !== null && (!Number.isInteger(minutes) || minutes < 1 || minutes > 60)) throw new Error('尝试时长应为 1–60 分钟，也可以暂不设定');
  if (input.preferredTime && !isTime(input.preferredTime)) throw new Error('请填写有效的希望开始时间');
  const entry = { id: newId(), role: 'student', date, at: clock, revision: (previous?.revision || 0) + 1, mood: input.mood, energy: input.energy, issue: input.issue, problem: optional(input.problem, 1000), minutes, preferredTime: input.preferredTime || '', shareProblem: input.shareProblem === true, sourceKind: source, recordedBy: source === 'parent_relay' ? 'parent' : 'child', deviceMode: state.family.deviceMode };
  entry.source = sourceLabel(entry);
  state.dailyEntries.push(entry);
  state.checkins = state.checkins.filter(item => item.date !== date);
  state.checkins.push({ id: newId(), date, mood: entry.mood, at: clock, sourceKind: source, source: entry.source });
}

export function activeSession(state) {
  return state.sessions.find(session => session.status === 'running' || session.status === 'paused') || null;
}
export function elapsedSeconds(session, clock = Date.now()) {
  return Math.max(0, Math.floor(((session.elapsedMs || 0) + (session.status === 'running' ? Math.max(0, clock - session.startedAt) : 0)) / 1000));
}
export function taskClashes(state, candidate) {
  const start = Number(candidate.time?.slice(0, 2)) * 60 + Number(candidate.time?.slice(3));
  if (!Number.isFinite(start)) return [];
  return state.tasks.filter(task => {
    if (task.id === candidate.id || task.date !== candidate.date || !['ready', 'proposed'].includes(task.state)) return false;
    const otherStart = Number(task.time.slice(0, 2)) * 60 + Number(task.time.slice(3));
    return start < otherStart + task.minutes && otherStart < start + candidate.minutes;
  });
}

export function reduceFamily(state, action, role, clock = Date.now()) {
  if (!['parent', 'student'].includes(role)) throw new Error('请先选择体验角色');
  const next = validateStored(structuredClone(state));
  const requireRole = needed => { if (role !== needed) throw new Error('请在相应角色中完成这个操作'); };
  const findTask = id => { const task = next.tasks.find(item => item.id === id); if (!task) throw new Error('没有找到这项计划'); return task; };
  const date = localDay(clock);
  if (action.type === 'device-mode') {
    requireRole('parent');
    if (!deviceModes[action.mode]) throw new Error('请选择家庭的设备模式');
    next.family.deviceMode = action.mode;
    next.family.watchModel = optional(action.watchModel, 100);
  } else if (action.type === 'assisted-checkin') {
    requireRole('parent');
    if (!['child_shared', 'parent_relay', 'parent_observation'].includes(action.sourceKind)) throw new Error('请说明这份信息来自哪里');
    if (action.sourceKind === 'parent_observation') {
      if (!issueLabels[action.issue]) throw new Error('请选择观察到的情况');
      next.childObservations.push({ id: newId(), date, at: clock, sourceKind: 'parent_observation', role: 'parent', issue: action.issue, problem: text(action.problem, 1000, '具体观察'), deviceMode: next.family.deviceMode });
    } else {
      if (action.childConfirmed !== true) throw new Error('请先听孩子表达，再确认按孩子的意思记录；不确定时可记录为家长观察');
      appendChildDaily(next, action, clock, action.sourceKind);
    }
  } else if (action.type === 'daily-entry') {
    const labels = role === 'student' ? moodLabels : parentMoodLabels;
    if (!labels[action.mood] || !energyLabels[action.energy] || !issueLabels[action.issue]) throw new Error('请填写心情、精力和当前困难');
    const previous = latestDaily(next, role, date);
    const entry = { id: newId(), role, date, at: clock, revision: (previous?.revision || 0) + 1, mood: action.mood, energy: action.energy, issue: action.issue, problem: optional(action.problem, 1000), source: '家长自述与观察', sourceKind: 'parent_self' };
    if (role === 'student') {
      appendChildDaily(next, action, clock, 'child_direct');
    } else {
      if (!supportLabels[action.support]) throw new Error('请选择今天能提供的支持');
      entry.support = action.support;
      next.dailyEntries.push(entry);
    }
  } else if (action.type === 'generate-plan') {
    requireRole('parent');
    if (next.actionPlans.some(plan => plan.date === date && ['active', 'review'].includes(plan.status))) throw new Error('今天已有试行方案，请先回顾或暂停，再制定下一版。');
    const previous = [...next.actionPlans].reverse().find(plan => plan.date === date);
    const proposal = suggestPlan(next, date, clock, optional(action.question, 1000));
    for (const plan of next.actionPlans) if (plan.date === date && ['draft', 'offered'].includes(plan.status)) plan.status = 'superseded';
    next.actionPlans.push({ ...proposal, id: newId(), date, createdAt: clock, status: 'draft', question: optional(action.question, 1000), previousPlanId: previous?.id || null, attempt: (previous?.attempt || 0) + 1 });
  } else if (action.type === 'offer-plan') {
    requireRole('parent');
    const plan = next.actionPlans.find(item => item.id === action.id);
    if (!plan || plan.status !== 'draft') throw new Error('请先生成待核对的方案');
    if (plan.date !== date || plan.sourceKey !== planInputKey(next, date)) throw new Error('状态或执行记录已有变化，请根据最新信息重新生成方案');
    const original = plan.targetTaskId ? findTask(plan.targetTaskId) : null;
    if (original && taskVersion(original) !== plan.targetVersion) throw new Error('关联任务已经变化，请重新生成方案');
    const minutes = Number(action.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60 || !isDay(action.date) || action.date < date || !isTime(action.time)) throw new Error('请核对方案的日期、时间和时长（1–60 分钟）');
    if (Number(action.time.slice(0, 2)) * 60 + Number(action.time.slice(3)) + minutes > 1440) throw new Error('请把跨天安排拆开');
    if (action.date === date) {
      const currentTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(clock));
      if (action.time < currentTime) throw new Error('开始时间已经过去，请选择新的时间或日期');
    }
    const task = { id: original?.id, title: text(action.title, 60, '任务名称'), firstStep: text(action.firstStep, 160, '第一步'), subject: plan.suggestedTask.subject, date: action.date, time: action.time, minutes };
    if (taskClashes(next, task).length) throw new Error('这个时间与已有安排冲突，请调整');
    if (activeSession(next)?.taskId === original?.id && original) throw new Error('关联任务正在进行，请先结束或改用其他任务');
    plan.suggestedTask = task;
    plan.status = 'offered';
    plan.offeredAt = clock;
  } else if (['accept-plan', 'decline-plan', 'record-plan-agreement'].includes(action.type)) {
    const assisted = action.type === 'record-plan-agreement';
    if (assisted) {
      requireRole('parent');
      if (action.childConfirmed !== true || !['agree', 'adjust'].includes(action.decision)) throw new Error('请先与孩子商量，再记录孩子的明确意见');
    } else requireRole('student');
    const accepting = assisted ? action.decision === 'agree' : action.type === 'accept-plan';
    const plan = next.actionPlans.find(item => item.id === action.id);
    if (!plan) throw new Error('方案不存在');
    if (accepting && ['active', 'review', 'reviewed'].includes(plan.status)) return state;
    if (plan.status !== 'offered') throw new Error('这份方案已经处理过了');
    plan.agreementSource = assisted ? 'parent_relay' : 'child_direct';
    if (!accepting) { plan.status = 'declined'; plan.childResponse = optional(action.reason, 400); }
    else {
      if (plan.date !== date || plan.sourceKey !== planInputKey(next, date)) throw new Error('你们的状态已有更新，请家长根据新记录调整方案');
      const original = plan.targetTaskId ? findTask(plan.targetTaskId) : null;
      if (original && (taskVersion(original) !== plan.targetVersion || activeSession(next)?.taskId === original.id)) throw new Error('原来的任务已变化，请先让家长重新核对');
      if (taskClashes(next, { ...plan.suggestedTask, id: original?.id }).length) throw new Error('时间出现了新冲突，请一起调整');
      const accepted = { ...plan.suggestedTask, id: original?.id || newId(), state: 'ready', createdBy: 'family', createdAt: original?.createdAt || clock, note: '双方共同确认的个性化试行方案', reminders: original?.reminders || [], planId: plan.id };
      if (original) {
        plan.originalTask = { title: original.title, date: original.date, time: original.time, minutes: original.minutes, firstStep: original.firstStep, state: original.state };
        Object.assign(original, accepted);
      } else next.tasks.push(accepted);
      plan.taskId = accepted.id;
      plan.status = 'active'; plan.acceptedAt = clock;
      next.habit = { id: plan.habitId, proposed: null, activeSince: date };
    }
  } else if (action.type === 'parent-plan-step') {
    requireRole('parent');
    const plan = next.actionPlans.find(item => item.id === action.id);
    const index = Number(action.index);
    if (!plan || !['active', 'review'].includes(plan.status) || !Number.isInteger(index) || index < 0 || index >= plan.parentSteps.length) throw new Error('目前不能更新这项配合行动');
    plan.parentDone = plan.parentDone.includes(index) ? plan.parentDone.filter(item => item !== index) : [...plan.parentDone, index];
  } else if (action.type === 'plan-feedback' || action.type === 'record-child-feedback') {
    const assisted = action.type === 'record-child-feedback';
    if (assisted) { requireRole('parent'); if (action.childConfirmed !== true) throw new Error('请按孩子的实际表达记录，不替孩子评价'); }
    const feedbackRole = assisted ? 'student' : role;
    const plan = next.actionPlans.find(item => item.id === action.id);
    if (!plan || !['review', 'reviewed'].includes(plan.status)) throw new Error('先结束一次方案任务，再记录双方回顾');
    if (assisted && plan.feedback.student && plan.feedback.student.sourceKind !== 'parent_relay') throw new Error('孩子已经有自己的反馈，请由孩子更新；家长可以补充自己的回顾');
    if (!['helpful', 'same', 'hard'].includes(action.rating)) throw new Error('请选择本次感受');
    plan.feedback[feedbackRole] = { rating: action.rating, note: text(action.note, 600, '回顾'), share: feedbackRole === 'student' ? assisted || action.share === true : false, sourceKind: assisted ? 'parent_relay' : role === 'student' ? 'child_direct' : 'parent_self', at: clock };
    if (plan.feedback.student && plan.feedback.parent) plan.status = 'reviewed';
  } else if (action.type === 'cancel-plan') {
    requireRole('parent');
    const plan = next.actionPlans.find(item => item.id === action.id);
    if (!plan || ['reviewed', 'cancelled', 'superseded'].includes(plan.status)) throw new Error('这份方案不需要再暂停');
    if (activeSession(next)?.taskId === plan.taskId && plan.taskId) throw new Error('请先让孩子结束当前计时');
    plan.status = 'cancelled'; plan.cancelledAt = clock;
    const related = next.tasks.find(item => item.id === plan.taskId);
    if (related && related.state === 'ready') {
      if (plan.originalTask) { Object.assign(related, plan.originalTask); delete related.planId; }
      else related.state = 'archived';
    }
  } else if (action.type === 'add-task') {
    const minutes = Number(action.minutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 60) throw new Error('每次小任务设置为 1–60 分钟');
    if (!isDay(action.date) || action.date < date) throw new Error('请选择今天或以后的有效日期');
    if (!isTime(action.time)) throw new Error('请填写有效的开始时间');
    if (Number(action.time.slice(0, 2)) * 60 + Number(action.time.slice(3)) + minutes > 1440) throw new Error('请把跨天任务拆成两项');
    if (!['阅读', '数学', '语文', '英语', '生活', '其他'].includes(action.subject)) throw new Error('请选择任务类型');
    const task = { id: newId(), title: text(action.title, 60, '任务名称'), firstStep: text(action.firstStep, 160, '第一步'), minutes, date: action.date, time: action.time, subject: action.subject, state: role === 'parent' ? 'proposed' : 'ready', createdBy: role, note: optional(action.note), createdAt: clock, reminders: [] };
    if (taskClashes(next, task).length) throw new Error('这个时间已有安排，试着换个开始时间。');
    next.tasks.push(task);
  } else if (['accept-task', 'decline-task', 'record-task-response'].includes(action.type)) {
    const assisted = action.type === 'record-task-response';
    if (assisted) {
      requireRole('parent');
      if (action.childConfirmed !== true || !['agree', 'adjust'].includes(action.decision)) throw new Error('请先问过孩子，再记录孩子的意见');
    } else requireRole('student');
    const task = findTask(action.id);
    if (task.state !== 'proposed') throw new Error('这项提议已经处理过了');
    task.state = (assisted ? action.decision === 'agree' : action.type === 'accept-task') ? 'ready' : 'declined';
    task.responseSource = assisted ? 'parent_relay' : 'child_direct';
    task.response = optional(action.reason, 300);
    task.respondedAt = clock;
  } else if (action.type === 'archive-task') {
    const task = findTask(action.id);
    if (activeSession(next)?.taskId === task.id) throw new Error('先结束当前学习，再移除计划');
    task.state = 'archived';
  } else if (action.type === 'offline-session') {
    requireRole('parent');
    if (!['parent_relay', 'parent_observation'].includes(action.sourceKind)) throw new Error('请选择本次记录的来源');
    if (action.sourceKind === 'parent_relay' && action.childConfirmed !== true) throw new Error('请按孩子的实际表达记录；不确定时可记为家长观察');
    if (activeSession(next)) throw new Error('还有 App 内计时未结束，请先结束，避免重复计算');
    const task = findTask(action.id);
    if (task.state !== 'ready' || task.date > date) throw new Error('请选择已约定且日期不晚于今天的任务');
    if (!['done', 'partial'].includes(action.outcome) || !['self', 'parent', 'app', 'unknown'].includes(action.promptedBy)) throw new Error('请选择执行情况与开始方式，不清楚时选择“不确定”');
    const minutes = action.minutes === '' || action.minutes == null ? null : Number(action.minutes);
    if (minutes !== null && (!Number.isFinite(minutes) || minutes < 0 || minutes > 240)) throw new Error('估计用时填写 0–240 分钟，也可以不填写');
    const plan = task.planId ? next.actionPlans.find(item => item.id === task.planId) : null;
    if (plan && plan.status !== 'active') throw new Error('这份方案已进入回顾，请先共同调整');
    const session = { id: newId(), taskId: task.id, date, status: 'finished', channel: 'offline', sourceKind: action.sourceKind, startedAt: null, firstStartedAt: null, endedAt: clock, recordedAt: clock, elapsedMs: minutes === null ? 0 : minutes * 60000, elapsedKnown: minutes !== null, promptedBy: action.promptedBy, outcome: action.outcome, reflection: text(action.reflection, 500, '执行记录'), checked: action.checked === true, help: [] };
    if (plan) { session.planId = plan.id; plan.status = 'review'; plan.sessionId = session.id; }
    next.sessions.push(session);
    if (action.outcome === 'done') { task.state = 'done'; task.completedAt = clock; }
  } else if (action.type === 'start') {
    requireRole('student');
    if (activeSession(next)) throw new Error('先回到正在进行的小任务');
    const task = findTask(action.id);
    if (task.state !== 'ready') throw new Error('请先同意计划，或选择还没完成的任务');
    if (task.date !== date) throw new Error('请从今天的任务开始');
    if (!['self', 'app', 'parent'].includes(action.promptedBy)) throw new Error('请选择这次开始的方式');
    next.sessions.push({ id: newId(), taskId: task.id, date, status: 'running', sourceKind: 'child_direct', channel: 'app', elapsedKnown: true, startedAt: clock, firstStartedAt: clock, elapsedMs: 0, targetSeconds: task.minutes * 60, promptedBy: action.promptedBy, help: [] });
    if (task.planId) {
      const plan = next.actionPlans.find(item => item.id === task.planId);
      if (plan && !['active'].includes(plan.status)) throw new Error('这份方案已进入回顾或暂停，请先共同调整');
      next.sessions.at(-1).planId = task.planId;
    }
  } else if (action.type === 'pause' || action.type === 'resume') {
    requireRole('student');
    const session = activeSession(next);
    if (!session) throw new Error('当前没有进行中的学习');
    if (action.type === 'pause' && session.status === 'running') { session.elapsedMs += Math.max(0, clock - session.startedAt); session.status = 'paused'; }
    if (action.type === 'resume' && session.status === 'paused') { session.status = 'running'; session.startedAt = clock; }
  } else if (action.type === 'help') {
    requireRole('student');
    const task = findTask(action.taskId);
    if (!helpLabels[action.reason]) throw new Error('请选择需要的帮助');
    const request = { id: newId(), taskId: task.id, reason: action.reason, detail: optional(action.detail, 400), date, at: clock, status: 'open', response: '' };
    next.support.push(request);
    const session = activeSession(next);
    if (session?.taskId === task.id) session.help.push(request.id);
    if (session?.taskId === task.id && session.status === 'running' && ['tired', 'change'].includes(action.reason)) { session.elapsedMs += Math.max(0, clock - session.startedAt); session.status = 'paused'; }
  } else if (action.type === 'respond-help') {
    requireRole('parent');
    const request = next.support.find(item => item.id === action.id);
    if (!request) throw new Error('这条求助不存在');
    request.response = text(action.response, 500, '回复');
    request.status = 'replied';
    request.repliedAt = clock;
  } else if (action.type === 'resolve-help') {
    requireRole('student');
    const request = next.support.find(item => item.id === action.id);
    if (!request) throw new Error('这条求助不存在');
    request.status = 'resolved';
  } else if (action.type === 'finish') {
    requireRole('student');
    const session = activeSession(next);
    if (!session) throw new Error('这次学习已经结束');
    if (!['done', 'partial'].includes(action.outcome)) throw new Error('请选择完成情况');
    session.elapsedMs = elapsedSeconds(session, clock) * 1000;
    session.status = 'finished';
    session.endedAt = clock;
    session.outcome = action.outcome;
    session.reflection = text(action.reflection, 500, '小回顾');
    session.checked = action.checked === true;
    const task = findTask(session.taskId);
    if (action.outcome === 'done') { task.state = 'done'; task.completedAt = clock; }
    if (session.planId) {
      const plan = next.actionPlans.find(item => item.id === session.planId);
      if (plan) { plan.status = 'review'; plan.sessionId = session.id; }
    }
  } else if (action.type === 'checkin') {
    requireRole('student');
    if (!moodLabels[action.mood]) throw new Error('请选择此刻的状态');
    next.checkins = next.checkins.filter(item => item.date !== date);
    next.checkins.push({ id: newId(), date, mood: action.mood, at: clock, sourceKind: 'child_direct', source: '孩子直接填写' });
    const daily = latestDaily(next, 'student', date);
    if (daily) next.dailyEntries.push({ ...daily, id: newId(), at: clock, mood: action.mood, revision: daily.revision + 1, sourceKind: 'child_direct', source: '孩子直接填写' });
  } else if (action.type === 'propose-habit') {
    requireRole('parent');
    if (!habits.some(habit => habit.id === action.id)) throw new Error('没有这个习惯目标');
    if (next.habit.id === action.id) throw new Error('这已经是我们的共同目标');
    next.habit.proposed = { id: action.id, at: clock };
  } else if (action.type === 'accept-habit' || action.type === 'decline-habit') {
    requireRole('student');
    if (!next.habit.proposed) throw new Error('没有待商量的习惯目标');
    if (action.type === 'accept-habit') { next.habit.id = next.habit.proposed.id; next.habit.activeSince = date; }
    next.habit.proposed = null;
  } else if (action.type === 'parent-note') {
    requireRole('parent');
    next.parentNotes.push({ id: newId(), date, text: text(action.text, 1000, '家长观察'), at: clock });
  } else if (action.type === 'review') {
    requireRole('student');
    next.reviews = next.reviews.filter(item => item.date !== date);
    next.reviews.push({ id: newId(), date, keep: text(action.keep, 500, '想保留的事'), change: optional(action.change, 500), at: clock });
  } else if (action.type === 'settings') {
    requireRole('parent');
    next.family = { ...next.family, name: text(action.name, 30, '家庭昵称'), child: text(action.child, 20, '孩子昵称'), parent: text(action.parent, 20, '家长称呼'), grade: text(action.grade, 30, '学段'), agreement: text(action.agreement, 100, '共同约定') };
  } else if (action.type === 'message') {
    next.messages.push({ id: newId(), from: role, content: text(action.content, 1000, '问题'), date, at: clock });
    next.messages.push({ id: newId(), from: 'coach', to: role, content: coachReply(action.content, next, role, clock), date, at: clock });
    next.messages = next.messages.slice(-100);
  } else throw new Error('未知的操作');
  next.updatedAt = clock;
  return next;
}

export function report(state, clock = Date.now()) {
  const date = localDay(clock);
  const dates = Array.from({ length: 7 }, (_, index) => localDay(clock - (6 - index) * 86400000));
  const sessions = state.sessions.filter(session => session.status === 'finished' && dates.includes(session.date));
  const started = state.sessions.filter(session => dates.includes(session.date));
  const ownStarts = started.filter(session => session.promptedBy === 'self' && session.sourceKind !== 'parent_observation').length;
  const knownStarts = started.filter(session => session.promptedBy !== 'unknown' && session.sourceKind !== 'parent_observation').length;
  const observedStarts = started.filter(session => session.sourceKind === 'parent_observation').length;
  const tasks = state.tasks.filter(task => task.date === date && !['archived', 'declined'].includes(task.state));
  return { dates, todayTasks: tasks, doneToday: tasks.filter(task => task.state === 'done').length, openHelp: state.support.filter(item => item.status === 'open'), sessions, starts: started.length, knownStarts, observedStarts, ownStarts, checks: sessions.filter(session => session.checked).length, minutes: Math.round(sessions.reduce((sum, session) => sum + session.elapsedMs, 0) / 60000), selfRate: knownStarts ? Math.round(ownStarts / knownStarts * 100) : null, mood: state.checkins.find(item => item.date === date)?.mood || null };
}
export function coachingCard(state, clock = Date.now()) {
  const summary = report(state, clock);
  const open = summary.openHelp.at(-1);
  if (open) return { title: '先接住这次求助', observation: `孩子主动选择了「${helpLabels[open.reason]}」。`, question: open.reason === 'tired' ? '「想先休息一下，还是把任务变小一点？」' : '「可以带我看看，你卡在哪一步了吗？」', action: '先听孩子描述，再共同选择一个小调整。不要根据一次求助判断能力或性格。', source: '根据孩子主动提交的求助 · 通用沟通提示' };
  if (summary.mood === 'tired' || summary.mood === 'worried') return { title: '今天可以轻一点', observation: `今天记录的状态是「${moodLabels[summary.mood]}」。这是当下反馈，不是评估。`, question: '「今天哪一件事最让你挂心？我们可以怎么调整？」', action: '和孩子商量是否缩小任务或调整顺序，先不要增加提醒频率。', source: `来源：${sourceLabel(state.checkins.find(item => item.date === localDay(clock)))} · 通用沟通提示` };
  return { title: summary.ownStarts ? '看见开始的那一小步' : '把第一步留给孩子', observation: summary.starts ? `最近 7 天有 ${summary.starts} 次尝试记录，其中 ${summary.ownStarts} 次标注为孩子填写或口述的自主开始；另有 ${summary.observedStarts} 次家长观察。` : '还没有真实的开始记录。先共同选一个容易开始的小目标。', question: '「你想先做哪一件？需要我帮你准备什么？」', action: '约定好之后留出空间。观察具体过程，再一起决定下次是否需要提醒。', source: '根据本机记录 · 不作教育效果推断' };
}
export function coachReply(message, state, role, clock = Date.now()) {
  if (/(不想活|自杀|自残|被虐待|伤害自己|窒息|昏迷)/.test(message)) return '这件事需要马上找人一起面对。如果你或孩子可能处于危险中，请立即联系当地紧急服务和可信赖的成年人；如果监护人可能是伤害来源，找其他可信赖的大人或儿童保护渠道。小树无法提供实时监护或代为报警。';
  if (/(诊断|抑郁症|ADHD|多动症|吃什么药|停药|药量)/i.test(message)) return '这些问题需要有资质的医生或心理专业人员评估。小树只能整理具体发生的事情、持续时间和需要询问的问题，不作诊断或用药建议。';
  if (role === 'parent') {
    const card = coachingCard(state, clock);
    if (/(催|不做|懒|拖|管|提醒)/.test(message)) return '先把“没开始”当作需要了解的情况。可以问：「是题目不清楚、第一步太大，还是今天有点累？」\n\n和孩子选一个很小的开始动作，约定什么时候再回来看看。一次只调整一件事，之后观察是否更容易开始。';
    return `${card.observation}\n\n可以这样问：${card.question}\n\n${card.action}`;
  }
  if (/(不会|不懂|难|卡|帮助)/.test(message)) return '我们先把问题变小。试着说：“我已经试过……，现在卡在……”。\n\n你也可以从正在做的任务里点「我卡住了」，把需要的帮助告诉家长。求助本身也是在学习。';
  if (/(累|不想|烦|压力|休息)/.test(message)) return '可以先停一停。你可以选择休息一下、换个开始步骤，或者和家长商量调整计划。\n\n如果正在计时，先点暂停；需要帮助时点「我卡住了 → 想休息一下」，家长端会收到这条请求。';
  return '先选今天一件小事，看看第一步是什么。开始前可以准备好材料，结束时回想一下哪个方法帮到了你。\n\n这一版小树使用本地规则提供提示，不会讲解具体题目或自动替你修改计划。';
}
