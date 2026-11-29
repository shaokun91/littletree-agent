import { sourceLabel, latestObservation, deviceModes } from './participation.js';

export const energyLabels = { low: '精力有点低', steady: '精力还可以', high: '精力很充足', unknown: '还不确定' };
export const parentMoodLabels = { calm: '比较平静', tired: '有点疲惫', worried: '有些担心', frustrated: '有点着急' };
export const issueLabels = { start: '开始有点难', amount: '事情有点多', understand: '有些地方不会', distraction: '容易被打断', check: '做完忘了检查', okay: '暂时没有困难', unsure: '还说不清楚' };
export const supportLabels = { independent: '今天较忙，先提供环境和材料', brief: '可以短暂陪孩子开始', together: '可以一起看一处具体困难' };
export const planStatusLabels = { draft: '待家长核对', offered: '等孩子商量', active: '一起试行中', review: '等双方回顾', reviewed: '已共同回顾', declined: '孩子希望调整', cancelled: '已暂停', superseded: '已由新方案替代' };

export function latestDaily(state, role, date) {
  return [...(state.dailyEntries || [])].reverse().find(entry => entry.role === role && entry.date === date) || null;
}
export function latestPlan(state) {
  return [...(state.actionPlans || [])].reverse().find(plan => !['superseded', 'cancelled'].includes(plan.status)) || null;
}
export function visibleDaily(entry, viewer) {
  if (!entry || entry.role === viewer) return entry;
  if (viewer === 'parent') return { ...entry, problem: entry.shareProblem ? entry.problem : '', hiddenProblem: Boolean(entry.problem && !entry.shareProblem) };
  return { role: 'parent', date: entry.date, support: entry.support };
}
export function planInputKey(state, date) {
  const child = latestDaily(state, 'student', date);
  const parent = latestDaily(state, 'parent', date);
  const recent = state.sessions.filter(session => session.status === 'finished').slice(-5).map(session => [session.id, session.outcome, session.checked]);
  return JSON.stringify([child?.id || null, parent?.id || null, state.checkins.find(entry => entry.date === date)?.at || null, recent, latestObservation(state, date)?.id || null, state.family.deviceMode || 'shared']);
}
export function taskVersion(task) {
  return task ? JSON.stringify([task.id, task.title, task.date, task.time, task.minutes, task.firstStep, task.state]) : null;
}
const strategies = {
  gentle: { title: '今天，轻一点开始', goal: '在可承受的状态下尝试一小步，允许暂停和调整。', habit: 'start', firstStep: '先和家长商量是否休息，再选任务里最小的一部分。', steps: ['看看自己是否需要休息，先把需要说出来。', '只选一小部分开始，不要求一次做完全部。', '结束时记录哪个调整让自己轻松了一点。'], parent: '先听孩子的感受，允许休息或缩小任务；这次不增加催促。' },
  understand: { title: '把卡住的地方说清楚', goal: '找出一个具体的不懂之处，并尝试有效求助。', habit: 'help', firstStep: '圈出题目或材料里最不清楚的一句，说说自己试过什么。', steps: ['先说清这件事要求做什么，找一个具体疑问。', '试过仍不明白时，用“我试过……卡在……”发出求助。', '收到帮助后再试一小步，记录哪种提示有用。'], parent: '先请孩子描述具体疑问，再提供一个提示，避免直接包办全部过程。' },
  amount: { title: '把一大件，拆成一小步', goal: '把负担较大的任务缩小为一个可开始的部分。', habit: 'start', firstStep: '列出最多三个小步骤，选最想先做的一个。', steps: ['先列小步骤，不要求一次处理所有任务。', '挑一个步骤开始，其他步骤暂时不追加。', '回顾这个范围是否合适，再决定下一步。'], parent: '先确认本次只做哪一部分，过程中不临时追加任务。' },
  distraction: { title: '给开始留一个安静角落', goal: '减少一个具体的干扰，试一小段，再观察是否有帮助。', habit: 'start', firstStep: '把这次不需要的东西先放开，准备好一项任务的材料。', steps: ['一起找一个可以减少的干扰，不评价谁不自律。', '选择一个任务开始，需要暂停就主动暂停。', '记录环境调整是否有帮助。'], parent: '约定回来查看的时间，尽量不在中途反复问进度。' },
  check: { title: '结束前，多看一眼', goal: '在提交或结束前，自主选择一处进行检查。', habit: 'check', firstStep: '开始前选好：结束时准备检查题意、步骤还是遗漏。', steps: ['先选这次最值得检查的一处。', '按自己的节奏完成一个小任务。', '结束前检查，再记录有没有新的发现。'], parent: '关注孩子怎样检查，给具体反馈，不只评价对错。' },
  start: { title: '让第一步更容易', goal: '明确一个可以马上行动的第一步，观察是否更容易开始。', habit: 'start', firstStep: '准备好材料，打开要做的内容，先读清第一个要求。', steps: ['自己选择先做什么，准备好材料。', '按约定开始；卡住时说出需要，而不是硬撑。', '记录这次由什么帮助自己开始，下次是否还需要。'], parent: '先问孩子愿意从哪一步开始，按共同约定给予支持，不自动增加提醒次数。' }
};

export function suggestPlan(state, date, clock = Date.now(), question = '') {
  const student = latestDaily(state, 'student', date);
  const parent = latestDaily(state, 'parent', date);
  const observation = latestObservation(state, date);
  const legacy = state.checkins.find(entry => entry.date === date);
  const sensitive = [question, student?.problem, parent?.problem, observation?.problem].filter(Boolean).join(' ');
  if (/(自杀|自残|不想活|伤害自己|被虐待|呼吸困难|昏迷|窒息)/.test(sensitive)) throw new Error('这可能涉及即时安全，请先联系当地紧急服务、可信赖的成年人或专业人员。小树暂不生成学习任务，也不能代为报警。');
  if (/(诊断|抑郁症|多动症|ADHD|用药|药量|停药|处方)/i.test(sensitive)) throw new Error('这些内容需要由专业人员评估。请先整理具体情况用于咨询，本次不将它自动转换为学习方案。');
  const evidence = [];
  const uncertainty = [];
  if (!student) uncertainty.push('今天还没有孩子直接表达或口述的状态；可以线下询问，不要求孩子自己使用手机。家长观察不代表孩子自述。');
  if (!parent) uncertainty.push('家长尚未填写今天的支持条件，方案中的陪伴方式需要核对。');
  if (student) evidence.push({ role: 'shared', label: `${sourceLabel(student)}：${energyLabels[student.energy]}；${issueLabels[student.issue]}`, date: student.date });
  if (student?.problem && student.shareProblem) evidence.push({ role: 'shared', label: `孩子选择分享的问题：${student.problem}`, date: student.date });
  if (parent) {
    evidence.push({ role: 'parent', label: `家长今日观察：${issueLabels[parent.issue]}；${parentMoodLabels[parent.mood]}`, date: parent.date });
    if (parent.problem) evidence.push({ role: 'parent', label: `家长的问题：${parent.problem}`, date: parent.date });
  }
  if (observation) evidence.push({ role: 'parent', label: `家长观察（未经孩子确认）：${issueLabels[observation.issue]}。${observation.problem}`, date: observation.date });
  evidence.push({ role: 'shared', label: `参与方式：${deviceModes[state.family.deviceMode || 'shared'].title}。${state.family.deviceMode === 'watch' ? '手表未连接，当前先用共用设备或家长转述。' : '方案不要求孩子拥有个人手机。'}`, date });
  if (question) evidence.push({ role: 'parent', label: `本次希望解决：${question}`, date });
  const mood = student?.mood || legacy?.mood;
  let issue = student?.issue && !['okay', 'unsure'].includes(student.issue) ? student.issue : observation?.issue || parent?.issue;
  if (!issue || ['okay', 'unsure'].includes(issue)) {
    const concern = `${question} ${parent?.problem || ''} ${observation?.problem || ''}`;
    issue = /不会|不懂|题意|求助/.test(concern) ? 'understand' : /太多|做不完/.test(concern) ? 'amount' : /分心|打断/.test(concern) ? 'distraction' : /检查|粗心/.test(concern) ? 'check' : 'start';
  }
  if (student?.issue === 'okay' && parent && !['okay', 'unsure'].includes(parent.issue)) uncertainty.push('双方对困难的感受不同，请先一起确认需要解决的是什么。');
  const gentle = student?.energy === 'low' || mood === 'tired';
  const strategyId = gentle ? 'gentle' : (strategies[issue] ? issue : 'start');
  const strategy = strategies[strategyId];
  const recentDates = Array.from({ length: 7 }, (_, index) => new Date(Date.parse(`${date}T12:00:00Z`) - index * 86400000).toISOString().slice(0, 10));
  const recent = state.sessions.filter(session => session.status === 'finished' && recentDates.includes(session.date)).slice(-5);
  const partial = recent.filter(session => session.outcome === 'partial').length;
  const previous = [...(state.actionPlans || [])].reverse().find(plan => plan.status === 'reviewed' && recentDates.includes(plan.date));
  if (previous?.feedback.student) evidence.push({ role: 'shared', label: `上次方案中，${sourceLabel(previous.feedback.student)}：「${{ helpful: '有帮助', same: '暂时差不多', hard: '还是有些难' }[previous.feedback.student.rating]}」。`, date: previous.date });
  if (previous?.feedback.parent) evidence.push({ role: 'parent', label: `上次家长反馈：${previous.feedback.parent.note}`, date: previous.date });
  if (recent.length) evidence.push({ role: 'shared', label: `最近 7 天中的 ${recent.length} 次结束记录：${partial} 次选择只做了一部分。`, date });
  const target = [...state.tasks].filter(task => ['ready', 'proposed'].includes(task.state) && task.date >= date && !state.sessions.some(session => session.taskId === task.id && ['running', 'paused'].includes(session.status))).sort((left, right) => `${left.date} ${left.time}`.localeCompare(`${right.date} ${right.time}`))[0] || null;
  const preferred = student?.minutes || 10;
  const smallerRetry = previous?.feedback.student?.rating === 'hard';
  const minutes = Math.max(1, Math.min(preferred, target?.minutes || preferred, gentle || partial >= 2 ? 10 : 20, smallerRetry ? Math.max(5, Math.floor((previous.suggestedTask.minutes || 10) * .75)) : 60));
  if (smallerRetry) uncertainty.push('孩子上次反馈仍有困难，本次先缩小尝试时长；是否合适仍需共同确认。');
  if (gentle) evidence.push({ role: 'shared', label: '孩子报告精力较低或有点累，因此先建议较小范围，时长仍由家庭调整。', date });
  if (partial >= 2) uncertainty.push('近期有部分完成的记录，先核对任务范围和困难原因，不推断孩子能力。');
  const support = parent?.support || 'brief';
  const supportAction = support === 'independent' ? '今天先帮助准备环境和材料，约定稍后查看；需要具体讲解时另约时间或找合适的人帮助。' : support === 'together' ? '在孩子提出需要时，一起看一处具体困难，再把下一步交还孩子。' : '在约定开始时短暂陪伴，明确第一步后，让孩子自己尝试。';
  const localTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(clock));
  let time = student?.preferredTime || target?.time || '';
  if ((target?.date || date) === date && time && time < localTime) { time = ''; uncertainty.push('原先时间已过去，请重新选择开始时间。'); }
  return {
    strategyId, title: strategy.title, goal: strategy.goal, habitId: strategy.habit,
    studentSteps: strategy.steps,
    parentSteps: [strategy.parent, supportAction, '结束后听孩子的回顾，分别记录这次是否合适，再决定下次怎样调整。'],
    evidence, uncertainty, sourceKey: planInputKey(state, date), targetTaskId: target?.id || null, targetVersion: taskVersion(target),
    suggestedTask: { title: target?.title || '一起选定的学习小任务', subject: target?.subject || '其他', date: target?.date || date, time, minutes, firstStep: strategy.firstStep },
    reason: gentle ? '根据今天的状态，先试一个更轻的小步骤。' : strategy.description || '结合今天的反馈，先尝试一个具体方法，再根据回顾调整。',
    mode: 'local-rules', parentDone: [], feedback: {}, attempt: 1
  };
}
