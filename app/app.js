import { STORE_KEY, VIEW_KEY, createFamily, validateStored, reduceFamily, report, coachingCard, habits, moodLabels, helpLabels, localDay, activeSession, elapsedSeconds } from './domain.js';
import { energyLabels, parentMoodLabels, issueLabels, supportLabels, planStatusLabels, latestDaily, latestPlan, visibleDaily } from './planning.js';
import { deviceModes, sourceLabel, latestObservation, elapsedLabel } from './participation.js';

const root = document.querySelector('#app');
const dialogRoot = document.querySelector('#dialog-root');
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const icon = name => `<i data-lucide="${name}" aria-hidden="true"></i>`;
let state;
let view = { role: null, tab: 'today' };
let storageError = '';
let toastTimer;
let returnFocus;
let installPrompt;
let registration;
let updateAvailable = false;
let updateRequested = false;
let selectedPlanId = null;
let journalScope = 'self';
let handoff = { step: 0, mood: '', energy: '', issue: '', saved: false };
const day = () => localDay();
const dateLabel = value => new Date(`${value}T12:00:00+08:00`).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Shanghai' });
const clockLabel = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
const task = id => state.tasks.find(item => item.id === id);
const currentHabit = () => habits.find(item => item.id === state.habit.id) || habits[0];
const ordered = items => [...items].sort((left, right) => `${left.date} ${left.time}`.localeCompare(`${right.date} ${right.time}`));
const icons = () => window.lucide?.createIcons({ attrs: { 'stroke-width': 1.8 } });
try {
  const stored = localStorage.getItem(STORE_KEY);
  state = stored ? validateStored(JSON.parse(stored)) : createFamily();
  if (!stored) localStorage.setItem(STORE_KEY, JSON.stringify(state));
  const savedView = JSON.parse(localStorage.getItem(VIEW_KEY) || '{}');
  if (['parent', 'student'].includes(savedView.role)) view = { role: savedView.role, tab: savedView.tab || 'today' };
} catch (error) { storageError = '浏览器中的数据暂时无法读取或保存。可先导出原始数据，再清空重新开始。'; state = createFamily(); }

function toast(message) {
  const element = document.querySelector('#toast');
  element.textContent = message;
  element.className = 'shown';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.className = '', 3500);
}
function rememberView() { try { localStorage.setItem(VIEW_KEY, JSON.stringify(view)); } catch { toast('角色偏好暂时无法保存'); } }
function saveAction(action) {
  if (storageError) throw new Error(storageError);
  const saved = localStorage.getItem(STORE_KEY);
  const latest = saved ? validateStored(JSON.parse(saved)) : state;
  const next = reduceFamily(latest, action, view.role);
  localStorage.setItem(STORE_KEY, JSON.stringify(next));
  state = next;
  render();
}
function badge(text, type = '') { return `<span class="badge ${type}">${text}</span>`; }
function section(title, action = '', label = '') { return `<div class="section-title"><h2>${title}</h2>${action ? `<button class="text-action" data-action="${action}">${label}${icon('chevron-right')}</button>` : ''}</div>`; }
function blank(title, text) { return `<div class="empty">${icon('sprout')}<h3>${title}</h3><p>${text}</p></div>`; }
function tree() { return '<div class="little-plant" aria-hidden="true"><div class="plant-glow"></div><span class="stem"></span><span class="leaf left"></span><span class="leaf right"></span><span class="leaf top"></span><span class="pot"></span><span class="plant-dot one"></span><span class="plant-dot two"></span></div>'; }
function tabs() {
  const items = view.role === 'student' ? [['today', 'house', '今天'], ['habits', 'sprout', '小习惯'], ['growth', 'chart-no-axes-combined', '成长'], ['profile', 'smile', '我的']] : [['today', 'house', '家庭'], ['plans', 'calendar-days', '计划'], ['coach', 'heart-handshake', '陪伴'], ['profile', 'user-round', '我的']];
  return `<nav class="bottom-tabs" aria-label="底部导航">${items.map(([id, glyph, title]) => `<button class="${view.tab === id ? 'active' : ''}" data-action="tab" data-id="${id}" ${view.tab === id ? 'aria-current="page"' : ''}>${icon(glyph)}<span>${title}</span></button>`).join('')}</nav>`;
}
function header(title, subtitle) {
  const subtitleMarkup = /^[A-Z ,\-]+$/.test(subtitle) ? '' : `<span class="eyebrow">${subtitle}</span>`;
  return `<header class="screen-header"><div>${subtitleMarkup}<h1>${title}</h1></div><button class="avatar-button ${view.role}" data-action="switch-role" aria-label="切换体验角色">${view.role === 'student' ? icon('smile') : icon('heart-handshake')}</button></header>`;
}
function taskCard(item) {
  const student = view.role === 'student';
  const session = activeSession(state);
  const running = session?.taskId === item.id;
  const subjectIcon = { 阅读: 'book-open', 数学: 'shapes', 语文: 'notebook-pen', 英语: 'languages', 生活: 'backpack', 其他: 'sun' }[item.subject];
  const status = { ready: '已约定', proposed: '等你商量', done: '已完成', declined: '想再商量', archived: '已移除' }[item.state];
  return `<article class="task-card ${item.state}"><div class="task-card-top"><span class="subject-icon ${item.subject === '数学' ? 'peach' : ''}">${icon(subjectIcon || 'sun')}</span><div class="task-card-title"><small>${esc(item.subject)} · ${esc(item.time)} · ${item.minutes} 分钟</small><h3>${esc(item.title)}</h3></div>${item.state === 'done' ? `<span class="done-circle">${icon('check')}</span>` : ''}</div><div class="first-step">${icon('footprints')}<span>${esc(item.firstStep)}</span></div><div class="task-card-bottom">${badge(running ? '正在进行' : status, item.state === 'proposed' ? 'warm' : '')}${student && item.state === 'ready' ? `<button class="small-primary" data-action="${running ? 'focus' : 'start'}" data-id="${item.id}">${running ? '继续这一步' : '开始这一小步'}${icon('arrow-right')}</button>` : student && item.state === 'proposed' ? `<button class="text-action" data-action="task-proposal" data-id="${item.id}">看看这个提议${icon('chevron-right')}</button>` : !student && ['ready', 'proposed'].includes(item.state) ? `<button class="text-action muted" data-action="archive" data-id="${item.id}">移除提议</button>` : ''}</div>${item.response ? `<p class="response-line">孩子说：${esc(item.response)}</p>` : ''}${parentTaskActions(item)}</article>`;
}
function onboarding() {
  return `<main class="onboarding"><div class="onboarding-brand">${icon('sprout')}<span>小树 <small>LittleTree</small></span></div><div class="intro-copy"><h1>家长有方法，<br>孩子有参与。</h1><p>一个家长 App，<br>用家里现有的设备，一起找到下一步。</p></div><div class="role-options"><button class="role-card parent primary-role" data-action="role" data-id="parent"><span class="role-icon">${icon('heart-handshake')}</span><span><strong>我是家长，开始使用</strong><small>制定方案，邀请孩子表达与选择</small></span>${icon('arrow-up-right')}</button><button class="role-card student" data-action="role" data-id="student"><span class="role-icon">${icon('backpack')}</span><span><strong>孩子参与入口</strong><small>共用设备也能进入，无需自己的手机</small></span>${icon('arrow-up-right')}</button></div><p class="onboarding-note">默认共用手机或平板，可在家长端设置参与方式。<br>本机体验，不是独立账号或设备同步。</p><button class="text-action install-link" data-action="install">${icon('download')}添加到家长的 iPhone 主屏幕</button></main>`;
}
function studentToday() {
  const summary = report(state);
  const todayTasks = ordered(summary.todayTasks);
  const agreed = todayTasks.filter(item => item.state !== 'proposed');
  const progress = agreed.length ? Math.round(summary.doneToday / agreed.length * 100) : 0;
  const session = activeSession(state);
  const replies = state.support.filter(item => item.status === 'replied');
  return `${header(`${esc(state.family.child)}，今天怎么样？`, dateLabel(day()))}<section class="student-hero"><div><span class="hero-label">每一次开始，都在长大</span><h2>不用一下做很多，<br>先迈出一小步。</h2><p>今天 ${summary.doneToday} / ${agreed.length} 个小约定已完成</p><div class="mini-track"><span style="width:${progress}%"></span></div></div>${tree()}</section><div class="mood-card"><div><strong>先看看自己的状态</strong><span>你选的状态，家长也能看到</span></div><div class="mood-options">${[['ready', 'sun'], ['okay', 'cloud-sun'], ['tired', 'moon'], ['worried', 'cloud-drizzle']].map(([key, glyph]) => `<button class="${summary.mood === key ? 'selected' : ''}" data-action="mood" data-id="${key}" aria-pressed="${summary.mood === key}">${icon(glyph)}<span>${moodLabels[key]}</span></button>`).join('')}</div></div>${session ? `<button class="active-strip" data-action="focus">${icon('timer')}<span>还有一个小任务在${session.status === 'paused' ? '休息中' : '进行中'}</span>${icon('arrow-right')}</button>` : ''}${replies.map(item => `<button class="reply-strip" data-action="show-reply" data-id="${item.id}">${icon('message-circle-heart')}<span>家长回应了你的求助<small>${esc(item.response.slice(0, 35))}</small></span>${icon('chevron-right')}</button>`).join('')}${section('今天的小计划', 'add-task', '自己加一个')}${todayTasks.length ? todayTasks.map(taskCard).join('') : blank('今天，还可以留一点空白', '想做些什么？可以自己添加一个小目标。')}<button class="coach-teaser" data-action="chat">${icon('sparkles')}<span><strong>卡住的时候，小树陪你想一想</strong><small>说说你的困难，找一个更小的开始。</small></span>${icon('chevron-right')}</button><div class="gentle-note">${icon('leaf')}完成多少不是你的分数，试过的方法才是收获。</div>`;
}
function studentHabits() {
  const selected = currentHabit();
  const proposal = habits.find(item => item.id === state.habit.proposed?.id);
  return `${header('小习惯，慢慢长', 'ONE SMALL HABIT AT A TIME')}<section class="habit-hero"><span class="rounded-symbol">${icon(selected.icon)}</span><span class="eyebrow">我们正在一起练习</span><h2>${selected.title}</h2><p>${selected.description}</p><span class="badge">共同目标 · 从 ${state.habit.activeSince.slice(5).replace('-', '/')} 开始</span></section>${proposal ? `<section class="card proposal"><span class="eyebrow">家长的一个新提议</span><h3>下一步试试「${proposal.title}」？</h3><p>${proposal.description}你也可以先继续现在的目标。</p><div class="two-actions"><button class="secondary" data-action="decline-habit">先保持现在的</button><button class="primary" data-action="accept-habit">我愿意试试</button></div></section>` : ''}${section('我们各自做一点')}<div class="agreement-steps"><div><span class="step-number">01</span><section><h3>我可以这样做</h3><p>${selected.student}</p></section></div><div><span class="step-number warm">02</span><section><h3>家长也会配合我</h3><p>${selected.parent}</p></section></div><div><span class="step-number">03</span><section><h3>做完，聊一小会儿</h3><p>${selected.prompt}</p></section></div></div>${section('每个习惯都有自己的节奏')}<div class="habit-options">${habits.map(item => `<div class="mini-habit ${item.id === selected.id ? 'selected' : ''}">${icon(item.icon)}<strong>${item.title}</strong><span>${item.id === selected.id ? '正在练习' : '以后慢慢来'}</span></div>`).join('')}</div><div class="quote-card">“今天没做到，也可以明天再试。<br>我们不需要连续打卡来证明自己。”</div>`;
}
function growth() {
  const summary = report(state);
  const latest = [...summary.sessions].reverse();
  return `${header('看见自己的小进步', 'YOUR PACE, YOUR GROWTH')}<section class="growth-intro"><span>${icon('sprout')}</span><h2>不是和别人比，<br>是更了解自己一点。</h2><p>这里记录过程，没有排名。</p></section><div class="stat-pair"><div><span>${icon('sunrise')}自己想开始</span><strong>${summary.ownStarts}<small>次</small></strong><p>共 ${summary.starts} 条记录 · ${summary.observedStarts} 条家长观察</p></div><div><span>${icon('list-checks')}做完有检查</span><strong>${summary.checks}<small>次</small></strong><p>最近 7 天的结束回顾</p></div></div><section class="card"><div class="section-title"><h2>这一周的小脚印</h2><span class="muted-label">有记录的日子</span></div><div class="week-dots">${summary.dates.map(date => { const count = summary.sessions.filter(item => item.date === date).length; return `<div class="${count ? 'has-record' : ''}"><span>${['日', '一', '二', '三', '四', '五', '六'][new Date(`${date}T12:00:00Z`).getUTCDay()]}</span><b>${count ? icon('leaf') : Number(date.slice(-2))}</b><small>${count ? `${count} 次` : '—'}</small></div>`; }).join('')}</div></section>${section('把收获留给自己', 'daily-review', '写个回顾')}${latest.length ? latest.slice(0, 8).map(session => `<article class="reflection-card"><div>${badge(session.outcome === 'done' ? '完成一小步' : '试过，也有收获')}<span>${session.date.slice(5).replace('-', '/')}</span></div><h3>${esc(task(session.taskId)?.title || '一次小任务')}</h3><p>“${esc(session.reflection)}”</p><small>${session.checked ? '做过检查 · ' : ''}${session.promptedBy === 'self' ? '自己想开始' : session.promptedBy === 'parent' ? '家长提醒后开始' : session.promptedBy === 'app' ? '看到 App 后开始' : '开始方式未确认'} · ${elapsedLabel(session)} · ${sourceLabel(session)}</small></article>`).join('') : blank('第一片小叶子，等你来记录', '完成或暂停一个小任务，写下一点发现。')}${state.reviews.slice(-3).reverse().map(item => `<article class="reflection-card"><span class="eyebrow">${item.date} · 我的回顾</span><h3>想保留：${esc(item.keep)}</h3>${item.change ? `<p>想调整：${esc(item.change)}</p>` : ''}</article>`).join('')}`;
}
function parentToday() {
  const summary = report(state);
  const card = coachingCard(state);
  const selected = currentHabit();
  return `${header('今天，轻松陪伴', `${esc(state.family.name)} · ${dateLabel(day())}`)}<section class="parent-hero"><span class="hero-label">不是每一步，都需要催促</span><h2>给孩子一点空间，<br>也给自己一点从容。</h2><div class="hero-family"><span class="child-avatar">${esc(state.family.child.slice(-1))}</span><div><strong>${esc(state.family.child)}</strong><small>${esc(state.family.grade)} · ${summary.mood ? `今天${moodLabels[summary.mood]}` : '今天还没有状态记录'}</small></div></div><span class="parent-sun">${icon('sun')}</span></section><div class="stat-pair"><div><span>今天的约定</span><strong>${summary.doneToday}<small> / ${summary.todayTasks.filter(item => item.state !== 'proposed').length}</small></strong><p>完成状态来自标明来源的记录</p></div><div><span>主动开始 · 最近 7 天</span><strong>${summary.ownStarts}<small>次</small></strong><p>共 ${summary.starts} 条记录 · ${summary.observedStarts} 条家长观察</p></div></div>${summary.openHelp.length ? `<button class="help-alert" data-action="tab" data-id="coach">${icon('hand-heart')}<span><strong>孩子有 ${summary.openHelp.length} 个需要你回应的请求</strong><small>先了解困难，再一起想办法。</small></span>${icon('chevron-right')}</button>` : ''}${section('今天可以这样支持', 'parent-coach', '看看依据')}<article class="card coaching-card"><div class="coaching-heading"><span>${icon('heart-handshake')}</span><h3>${card.title}</h3></div><p>${card.observation}</p><blockquote>${card.question}</blockquote><p>${card.action}</p><small>${card.source}</small></article><div class="shared-goal"><span>${icon(selected.icon)}</span><div><small>我们共同练习的小习惯</small><strong>${selected.title}</strong></div><button class="text-action" data-action="habit-select">一起调整${icon('chevron-right')}</button></div>${section('最近发生了什么')}<div class="timeline">${summary.sessions.length ? summary.sessions.slice(-3).reverse().map(session => `<div><span class="timeline-dot"></span><section><strong>${esc(state.family.child)}${session.outcome === 'done' ? '完成了' : '尝试了'}「${esc(task(session.taskId)?.title || '一个任务')}」</strong><p>${esc(session.reflection)}</p><small>${session.date} · ${sourceLabel(session)}</small></section></div>`).join('') : '<p class="quiet">还没有学习记录。孩子开始任务后，你们会共享执行情况。</p>'}</div>`;
}
function parentPlans() {
  const tasks = ordered(state.tasks.filter(item => item.state !== 'archived'));
  return `${header('一起商量的小计划', 'A PLAN WE BOTH AGREE ON')}<div class="plan-intro"><div><h2>计划里，也有孩子的选择。</h2><p>你提出安排，孩子同意后开始。<br>每项先说清楚一个小小的第一步。</p></div><button class="round-add" data-action="add-task" aria-label="提出新计划">${icon('plus')}</button></div>${tasks.length ? [...new Set(tasks.map(item => item.date))].map(date => `${section(date === day() ? '今天' : dateLabel(date))}${tasks.filter(item => item.date === date).map(taskCard).join('')}`).join('') : blank('从一个小约定开始', '点右上角加号，提出一个具体、可商量的任务。')}<div class="gentle-note">${icon('calendar-heart')}首版提醒在 App 内进行，未接入锁屏推送。</div>`;
}
function sharedReflections() {
  if (!state.reviews.length) return '';
  return `${section('孩子想保留和调整的事')}${state.reviews.slice(-3).reverse().map(review => `<article class="reflection-card"><span class="eyebrow">${review.date} · 孩子主动分享</span><h3>想保留：${esc(review.keep)}</h3>${review.change ? `<p>想调整：${esc(review.change)}</p>` : ''}</article>`).join('')}`;
}
function participationCard() {
  const mode = deviceModes[state.family.deviceMode];
  const childEntry = latestDaily(state, 'student', day());
  const observation = latestObservation(state, day());
  return `<section class="participation-card"><div class="participation-heading"><span>${icon(mode.icon)}</span><div><strong>孩子怎样参与？</strong><small>${mode.title}${state.family.deviceMode === 'watch' ? ' · 尚未连接' : ''}</small></div><button class="text-action" data-action="devices">设置${icon('chevron-right')}</button></div><p>${state.family.deviceMode === 'watch' ? '手表尚未接入，先一起使用这台设备，或由家长记录孩子口述。' : state.family.deviceMode === 'independent' ? '孩子可使用完整界面；本版本暂不跨手机或平板同步。' : '孩子不用有手机。在这台设备上选三项，或由你记录孩子的原话。'}</p><div class="two-actions"><button class="primary" data-action="child-handoff">一起选三项</button><button class="secondary" data-action="assisted-entry">我来帮忙记录</button></div><small class="source-caption">${childEntry ? `今日已有：${sourceLabel(childEntry)}` : observation ? '今日已有家长观察，尚未记录孩子自己的表达。' : '还没有孩子今天的表达，稍后再聊也可以。'}</small></section>`;
}
function devicePage() {
  return `${header('选择适合家里的参与方式', 'FAMILY PARTICIPATION')}<p class="sheet-copy">一个家长 App，让孩子通过手边可用的设备参与。无需为使用小树单独配手机。</p><form data-form="device-mode"><div class="device-options">${Object.entries(deviceModes).map(([id, mode]) => `<label class="device-option"><input type="radio" name="mode" value="${id}" ${id === state.family.deviceMode ? 'checked' : ''} required><span class="device-option-icon">${icon(mode.icon)}</span><span><strong>${mode.title}</strong><small>${mode.description}</small></span></label>`).join('')}</div><label>手表品牌或型号（可选，仅记录）<input name="watchModel" maxlength="100" placeholder="例如：家里使用的手表型号" value="${esc(state.family.watchModel || '')}"></label>${formEnd('保存参与方式')}</form><section class="card watch-status"><div>${icon('watch')}${badge('电话手表 · 尚未接入', 'warm')}</div><h3>先把一个小互动做好</h3><p>未来希望支持：简短提醒、选择状态、表达求助和结束反馈。需要按具体手表确认开放接口。</p><div class="watch-preview" aria-label="未来手表交互概念预览，尚未连接"><strong>准备开始了吗？</strong><span>我想开始</span><span>还需要休息</span><span>想找点帮助</span></div><p class="caption">上图只是交互概念。本版没有手表应用、配对、通知发送、语音采集或回传接口；不会把手表未响应视为孩子没有行动。</p></section><div class="caption">设备模式只调整入口和说明。本版同机保存，无账号登录和跨设备同步，也不是家长控制或屏幕锁定工具。</div>`;
}
function handoffPage() {
  if (handoff.saved) return `<div class="handoff-shell"><span class="rounded-symbol">${icon('check')}</span><h1>已经记下你的回答</h1><p>家长会看到这些选择，<br>你们可以一起商量下一步。</p><button class="primary full" data-action="handoff-return">把设备交还给家长</button></div>`;
  const steps = [
    { field: 'mood', title: '今天，你感觉怎么样？', labels: moodLabels },
    { field: 'energy', title: '现在还有多少精力？', labels: energyLabels },
    { field: 'issue', title: '哪件事需要一点帮助？', labels: issueLabels }
  ];
  const step = steps[handoff.step];
  return `<div class="handoff-shell"><button class="back-button" data-action="handoff-return">${icon('chevron-left')}交还家长，稍后再聊</button><div class="handoff-progress">${[0, 1, 2].map(index => `<span class="${index <= handoff.step ? 'active' : ''}"></span>`).join('')}</div><span class="eyebrow">一起选三项 · ${Math.min(handoff.step + 1, 3)} / 3</span>${step ? `<h1>${step.title}</h1><p>没有标准答案，也可以选择暂不确定。<br>你的选择会和家长共享。</p><div class="handoff-choices">${Object.entries(step.labels).map(([value, label]) => `<button data-action="handoff-answer" data-field="${step.field}" data-id="${value}">${label}${icon('chevron-right')}</button>`).join('')}</div>` : `<h1>这是你想表达的吗？</h1><div class="handoff-summary"><p>${moodLabels[handoff.mood]}</p><p>${energyLabels[handoff.energy]}</p><p>${issueLabels[handoff.issue]}</p></div><p>由你自己在共用屏幕上选择，<br>记下后家长会看到。</p><button class="primary full" data-action="handoff-save">记下我的回答，分享给家长</button><button class="secondary full" data-action="child-handoff">我想重新选</button>`}</div>`;
}
function parentTaskActions(item) {
  if (view.role !== 'parent') return '';
  const plan = item.planId ? state.actionPlans.find(entry => entry.id === item.planId) : null;
  if (plan && ['review', 'reviewed'].includes(plan.status)) return `<button class="offline-task-action" data-action="show-plan" data-id="${plan.id}">${icon('book-open')}查看这次方案回顾${icon('chevron-right')}</button>`;
  if (item.state === 'proposed') return `<button class="offline-task-action" data-action="record-task-response" data-id="${item.id}">${icon('message-circle')}线下商量，记录孩子意见${icon('chevron-right')}</button>`;
  if (item.state === 'ready' && item.date <= day()) return `<button class="offline-task-action" data-action="offline-session" data-id="${item.id}">${icon('notebook-pen')}记录一次线下尝试${icon('chevron-right')}</button>`;
  return '';
}
function parentPlanActions(plan) {
  if (view.role !== 'parent') return '';
  if (plan.status === 'offered') return `<section class="card assisted-plan"><h3>不需要孩子自己登录</h3><p>当面读一读方案，听孩子是否同意。你可以记录孩子的口头意见，也可以稍后把设备交给孩子确认。</p><button class="primary full" data-action="record-plan-agreement" data-id="${plan.id}">记录线下商量的结果</button></section>`;
  if (plan.status === 'active') return `<section class="card assisted-plan"><h3>在纸上完成，也能回顾</h3><p>实际学习可以在线下进行，之后记录结果与来源，不要求全程开着 App。</p><button class="primary full" data-action="offline-session" data-id="${plan.taskId}">记录这次线下尝试</button></section>`;
  if (['review', 'reviewed'].includes(plan.status) && (!plan.feedback.student || plan.feedback.student.sourceKind === 'parent_relay')) return `<section class="card assisted-plan"><h3>听孩子说，再帮忙记录</h3><p>请孩子说说是否有帮助；孩子暂时不想说，可以先保留空白，不替他评分。</p><button class="secondary full" data-action="record-child-feedback" data-id="${plan.id}">${plan.feedback.student ? '更新孩子口述回顾' : '记录孩子口述回顾'}</button></section>`;
  return '';
}
function dailyCard() {
  const own = latestDaily(state, view.role, day());
  const counterpart = latestDaily(state, view.role === 'parent' ? 'student' : 'parent', day());
  const mood = own ? (view.role === 'student' ? moodLabels : parentMoodLabels)[own.mood] : '';
  const plan = latestPlan(state);
  return `<section class="daily-journal-card"><div class="daily-card-heading"><span class="daily-icon">${icon('notebook-pen')}</span><div><h2>${view.role === 'student' ? '先说说今天的自己' : '今天，你也值得被关心'}</h2><p>${own ? `${mood} · ${energyLabels[own.energy]}` : '心情、精力、小困难，简单说几句就好。'}</p></div></div><div class="daily-card-footer"><span>${counterpart ? '另一端今天也有记录' : '可以先记录自己，不必等另一端'}</span><button class="small-primary" data-action="daily-entry">${own ? '更新今天' : '写下今天'}${icon('arrow-right')}</button></div><button class="text-action" data-action="daily-history">看看最近的记录${icon('chevron-right')}</button></section>${view.role === 'parent' ? `<button class="plan-entry" data-action="generate-plan"><span>${icon('sparkles')}</span><div><strong>${plan && ['active', 'review'].includes(plan.status) && plan.date === day() ? '继续这份行动方案' : '把今天的反馈，变成可执行方案'}</strong><small>结合双方状态与近期执行记录 · 本地规则版</small></div>${icon('chevron-right')}</button>` : ''}${plan && (view.role === 'parent' || ['offered', 'active', 'review', 'reviewed', 'declined'].includes(plan.status)) ? `<button class="current-plan-card" data-action="show-plan" data-id="${plan.id}"><div>${badge(planStatusLabels[plan.status], plan.status === 'offered' ? 'warm' : '')}<strong>${esc(plan.title)}</strong><small>${esc(plan.goal)}</small></div>${icon('arrow-up-right')}</button>` : ''}`;
}
function dailyHistory() {
  const role = view.role === 'parent' && journalScope === 'student' ? 'student' : view.role;
  const entries = [...state.dailyEntries].reverse().filter(entry => entry.role === role);
  const dates = [...new Set(entries.map(entry => entry.date))];
  return `${header('每天，都有新的自己', 'DAILY CHECK-IN')}<button class="back-button" data-action="tab" data-id="today">${icon('chevron-left')}回到今天</button>${view.role === 'parent' ? `<div class="journal-tabs"><button class="${journalScope === 'self' ? 'selected' : ''}" data-action="journal-scope" data-id="self">我的状态</button><button class="${journalScope === 'student' ? 'selected' : ''}" data-action="journal-scope" data-id="student">孩子分享的状态</button></div>` : ''}${dates.length ? dates.map(date => {
    const versions = entries.filter(entry => entry.date === date);
    const entry = visibleDaily(versions[0], view.role);
    const mood = (role === 'student' ? moodLabels : parentMoodLabels)[entry.mood];
    return `<article class="card daily-history-card"><div class="support-heading"><span class="eyebrow">${dateLabel(date)}</span>${badge(`${versions.length} 次记录`)}</div><h3>${mood} · ${energyLabels[entry.energy]}</h3><p>当前困难：${issueLabels[entry.issue]}</p>${role === 'student' ? `<p>${entry.minutes ? `愿意先尝试 ${entry.minutes} 分钟` : '暂未约定时长'}${entry.preferredTime ? ` · 希望 ${entry.preferredTime} 开始` : ''}</p>` : `<p>${supportLabels[entry.support]}</p>`}${entry.problem ? `<blockquote>${esc(entry.problem)}</blockquote>` : ''}${entry.hiddenProblem ? '<small>孩子选择暂不分享文字详情，可以温和地询问是否需要帮助。</small>' : ''}<small>${sourceLabel(entry)} · ${role === view.role ? (entry.shareProblem ? '文字也分享给家长' : role === 'student' ? '文字暂不分享给家长' : '个人心情与文字不显示在学生界面') : '按孩子选择的范围展示'}</small>${versions.length > 1 ? `<details><summary>查看当天的较早记录</summary>${versions.slice(1).map(item => { const record = visibleDaily(item, view.role); return `<div class="earlier-entry"><strong>${(role === 'student' ? moodLabels : parentMoodLabels)[record.mood]} · ${energyLabels[record.energy]}</strong><p>${issueLabels[record.issue]}</p>${record.problem ? `<p>${esc(record.problem)}</p>` : ''}</div>`; }).join('')}</details>` : ''}</article>`;
  }).join('') : blank('还没有记录', '从今天的一句话开始，记录不是打卡任务。')}`;
}
function observationHistory() {
  if (view.role !== 'parent' || journalScope !== 'student' || !state.childObservations.length) return '';
  return `${section('另外记录的家长观察')}${[...state.childObservations].reverse().slice(0, 14).map(entry => `<article class="card daily-history-card"><span class="eyebrow">${entry.date} · ${sourceLabel(entry)}</span><h3>${issueLabels[entry.issue]}</h3><p>${esc(entry.problem)}</p><small>独立保留为观察，没有覆盖孩子自己的表达。</small></article>`).join('')}`;
}
function planPage() {
  const plan = state.actionPlans.find(item => item.id === selectedPlanId) || latestPlan(state);
  if (!plan || view.role === 'student' && ['draft', 'superseded', 'cancelled'].includes(plan.status)) return `${header('一起制定小方案', 'A PLAN THAT FITS TODAY')}${blank('先听听今天的情况', '在首页写下状态，再由家长发起一份可商量的方案。')}`;
  const parent = view.role === 'parent';
  const related = task(plan.taskId || plan.targetTaskId);
  const feedback = plan.feedback?.[view.role];
  const stepTitle = parent ? '今天，家长这样配合' : '我可以做的三个小步骤';
  const steps = parent ? plan.parentSteps : plan.studentSteps;
  const ratings = { helpful: '有帮助', same: '暂时差不多', hard: '还是有些难' };
  const showTask = ['draft', 'offered'].includes(plan.status) ? plan.suggestedTask : related || plan.suggestedTask;
  return `${header('今天的行动方案', 'SMALL ACTIONS, SHARED UNDERSTANDING')}<button class="back-button" data-action="tab" data-id="today">${icon('chevron-left')}回到今天</button><section class="card adaptive-hero">${badge(planStatusLabels[plan.status], 'warm')}<h2>${esc(plan.title)}</h2><p>${esc(plan.goal)}</p><small>本地规则匹配 · 第 ${plan.attempt} 次试行建议</small></section>${plan.childResponse ? `<div class="quote-card">孩子希望调整：${esc(plan.childResponse)}</div>` : ''}<section class="card"><h3>这次具体做什么</h3><div class="plan-task-summary"><strong>${esc(showTask.title)}</strong><span>${showTask.date} · ${esc(showTask.time || '待选择时间')} · ${showTask.minutes} 分钟</span><p>第一步：${esc(showTask.firstStep)}</p></div>${parent && plan.targetTaskId && ['draft', 'offered'].includes(plan.status) ? '<p class="caption">这会在孩子同意后调整现有任务，不额外叠加作业；当前任务尚未改变。</p>' : ''}</section><section class="card"><h3>${stepTitle}</h3><div class="plan-checklist">${steps.map((step, index) => `<div>${parent && ['active', 'review'].includes(plan.status) ? `<button class="step-check ${plan.parentDone.includes(index) ? 'checked' : ''}" data-action="parent-plan-step" data-id="${plan.id}" data-index="${index}" aria-label="${plan.parentDone.includes(index) ? '取消' : '记录'}第 ${index + 1} 项配合行动">${plan.parentDone.includes(index) ? icon('check') : index + 1}</button>` : `<span class="step-number">${index + 1}</span>`}<p>${esc(step)}</p></div>`).join('')}</div></section>${!parent ? `<section class="card"><h3>家长也会配合我</h3><p class="sheet-copy">${plan.parentSteps.map(esc).join('<br>')}</p></section>` : ''}<details class="plan-evidence"><summary>为什么给出这个建议？</summary>${plan.evidence.filter(item => parent || item.role === 'shared').map(item => `<p><span>${item.date}</span>${esc(item.label)}</p>`).join('') || '<p>当前记录较少，先提供一个待双方核对的小步骤。</p>'}${parent ? plan.uncertainty.map(item => `<p class="uncertainty">${esc(item)}</p>`).join('') : ''}<p>这是基于输入与规则的试行建议，心情记录不代表心理诊断，时长可以协商。</p></details>${parent && plan.status === 'draft' ? `<button class="primary full" data-action="offer-plan" data-id="${plan.id}">核对安排，邀请孩子商量${icon('arrow-right')}</button><button class="secondary full" data-action="generate-plan">根据最新反馈重新生成</button>` : ''}${!parent && plan.status === 'offered' ? `<div class="two-actions"><button class="secondary" data-action="decline-plan" data-id="${plan.id}">想再调整</button><button class="primary" data-action="accept-plan" data-id="${plan.id}">同意并加入计划</button></div>` : ''}${plan.status === 'active' && !parent && related?.date === day() ? `<button class="primary full" data-action="${activeSession(state)?.taskId === related.id ? 'focus' : 'start'}" data-id="${related.id}">${icon('play')}开始这份方案的小任务</button>` : ''}${plan.status === 'active' && related?.date !== day() ? '<p class="caption">按约定日期执行；到那一天，任务会出现在“今天”。</p>' : ''}${['review', 'reviewed'].includes(plan.status) ? `<section class="card plan-feedback-card"><h3>试过之后，感觉怎么样？</h3>${feedback ? `<p>我的感受：${ratings[feedback.rating]}</p><blockquote>${esc(feedback.note)}</blockquote>` : '<p>分别记录真实感受，方案不是评分。</p>'}${parent && plan.feedback.student ? `<p>孩子反馈：${ratings[plan.feedback.student.rating]}</p><small>${sourceLabel(plan.feedback.student)}</small>${plan.feedback.student.share ? `<blockquote>${esc(plan.feedback.student.note)}</blockquote>` : '<small>孩子的文字暂不分享，可询问是否需要帮助。</small>'}` : ''}${!parent && plan.feedback.parent ? '<p>家长也完成了本次回顾。</p>' : ''}<button class="primary full" data-action="plan-feedback" data-id="${plan.id}">${feedback ? '更新我的回顾' : '记录我的感受'}</button>${parent && plan.status === 'reviewed' ? '<button class="secondary full" data-action="generate-plan">结合这次回顾，制定下一版</button>' : ''}</section>` : ''}${parent && ['draft', 'offered', 'active', 'review'].includes(plan.status) ? `<button class="text-action plan-cancel" data-action="cancel-plan" data-id="${plan.id}">暂停这份方案</button>` : ''}${parentPlanActions(plan)}`;
}
function parentCoach() {
  const card = coachingCard(state);
  return `${header('先理解，再支持', 'A LITTLE MORE UNDERSTANDING')}${section('孩子发来的需要')}<div>${state.support.length ? [...state.support].reverse().map(request => `<article class="card support-card"><div class="support-heading">${badge(helpLabels[request.reason], 'warm')}<small>${request.status === 'open' ? '等你回应' : request.status === 'resolved' ? '孩子已确认收到' : '已回应'}</small></div><h3>${esc(task(request.taskId)?.title || '学习任务')}</h3>${request.detail ? `<p>孩子说：“${esc(request.detail)}”</p>` : ''}${request.response ? `<blockquote>你的回复：${esc(request.response)}</blockquote>` : ''}<div class="task-card-bottom"><small>${request.date} · 孩子主动分享</small>${request.status === 'open' ? `<button class="small-primary" data-action="respond-help" data-id="${request.id}">回应一下${icon('arrow-right')}</button>` : ''}</div></article>`).join('') : blank('目前没有新的求助', '让孩子知道，遇到困难可以来找你。')}</div>${section('一张今天的陪伴卡')}<article class="card coaching-card"><h3>${card.title}</h3><p>${card.observation}</p><blockquote>${card.question}</blockquote><p>${card.action}</p><small>${card.source}</small></article><button class="coach-teaser" data-action="chat">${icon('sparkles')}<span><strong>不知道怎么开口？</strong><small>把情境说给小树，整理沟通思路。</small></span>${icon('chevron-right')}</button>${section('留给自己的观察', 'parent-note', '记一笔')}<p class="caption">这些观察不展示在学生界面；体验版可自由切换角色，不提供私密账户隔离。</p>${state.parentNotes.slice(-3).reverse().map(note => `<article class="reflection-card"><span class="eyebrow">${note.date} · 家长观察</span><p>${esc(note.text)}</p></article>`).join('')}`;
}
function profile() {
  return `${header(view.role === 'student' ? '我的小树' : '我们的家庭', 'GROW AT YOUR OWN PACE')}<section class="profile-card"><span class="profile-avatar">${icon(view.role === 'student' ? 'smile' : 'heart-handshake')}</span><h2>${esc(view.role === 'student' ? state.family.child : state.family.parent)}</h2><p>${esc(state.family.grade)} · ${esc(state.family.name)}</p>${badge(view.role === 'student' ? '学生视角' : '家长视角')}</section><div class="family-quote">${icon('quote')}<p>${esc(state.family.agreement)}</p><small>我们共同的约定</small></div><section class="menu-list">${view.role === 'parent' ? `<button data-action="devices">${icon('smartphone')}<span>家庭设备与参与方式<small>${deviceModes[state.family.deviceMode].title}${state.family.deviceMode === 'watch' ? ' · 手表未连接' : ''}</small></span>${icon('chevron-right')}</button>` : ''}<button data-action="install">${icon('download')}<span>添加到 iPhone 主屏幕<small>像 App 一样打开，首次加载后可离线使用</small></span>${icon('chevron-right')}</button><button data-action="switch-role">${icon('repeat-2')}<span>切换体验角色<small>同一家庭数据，两种协作视角</small></span>${icon('chevron-right')}</button>${view.role === 'parent' ? `<button data-action="settings">${icon('sliders-horizontal')}<span>家庭资料与约定</span>${icon('chevron-right')}</button><button data-action="export">${icon('download')}<span>导出家庭记录</span>${icon('chevron-right')}</button>` : ''}<button data-action="about">${icon('shield-check')}<span>哪些信息会被看见？</span>${icon('chevron-right')}</button>${updateAvailable ? `<button data-action="update">${icon('refresh-cw')}<span>更新到新版本</span>${icon('chevron-right')}</button>` : ''}${view.role === 'parent' ? `<button class="danger" data-action="reset">${icon('trash-2')}<span>清空体验记录</span>${icon('chevron-right')}</button>` : ''}</section><div class="profile-foot">小树 LittleTree · v0.4.1 iPhone 主屏幕版<br>本机角色体验 · 无云同步 · 本地规则提示</div>`;
}
function focusScreen() {
  const session = activeSession(state);
  if (!session) { view.tab = 'today'; return studentToday(); }
  const item = task(session.taskId);
  const elapsed = elapsedSeconds(session);
  const left = Math.max(0, session.targetSeconds - elapsed);
  return `<div class="focus-top"><button class="back-button" data-action="tab" data-id="today">${icon('chevron-left')}今天</button>${badge(session.status === 'paused' ? '休息一下' : '一步一步来')}</div><div class="focus-intro"><span class="eyebrow">ONE THING AT A TIME</span><h1>${esc(item.title)}</h1><p>${esc(item.firstStep)}</p></div><div class="timer-orbit"><div class="timer-leaf">${icon('leaf')}</div><strong id="timer-value">${clockLabel(left)}</strong><span id="timer-label">${session.status === 'paused' ? '已经暂停，按自己的节奏来' : left === 0 ? '这段时间到了，可以继续或回顾' : '剩余时间 · 不用着急'}</span></div><div class="focus-actions"><button class="secondary" data-action="${session.status === 'paused' ? 'resume' : 'pause'}">${icon(session.status === 'paused' ? 'play' : 'pause')}${session.status === 'paused' ? '继续这一步' : '暂停一下'}</button><button class="primary" data-action="finish">${icon('check')}结束并回顾</button></div><button class="help-button" data-action="help" data-id="${item.id}">${icon('hand-heart')}我卡住了，想找点帮助${icon('chevron-right')}</button><div class="focus-tip">${icon('sparkles')}做到哪一步都可以记录，计时结束不会自动标记完成。</div><p class="caption center">离开 App 后经过的时间仍会计入，请主动暂停。<br>这是计时工具，不测量你的专注程度。</p>`;
}
function render() {
  if (storageError) {
    root.innerHTML = `<main class="recovery"><h1>先把记录照顾好</h1><p>${esc(storageError)}</p><button class="primary" data-action="raw-export">导出原始记录</button><button class="secondary" data-action="recovery-reset">清空并重新开始</button></main>`; return;
  }
  if (!view.role) root.innerHTML = onboarding();
  else {
    const pages = view.role === 'student' ? { today: studentToday, habits: studentHabits, growth, profile, focus: focusScreen, journal: dailyHistory, plan: planPage } : { today: parentToday, plans: parentPlans, coach: parentCoach, profile, journal: dailyHistory, plan: planPage, devices: devicePage, participate: handoffPage };
    if (!pages[view.tab]) view.tab = 'today';
    let content = pages[view.tab]();
    if (view.tab === 'today') content = content.replace('</header>', `</header>${view.role === 'parent' ? participationCard() : ''}${dailyCard()}`);
    if (view.tab === 'journal') content += observationHistory();
    root.innerHTML = `<div class="app-status"><span>${icon('sprout')}小树<span class="status-divider">/</span>${view.role === 'student' || view.tab === 'participate' ? '孩子参与' : '家长主界面'}</span><button data-action="about">体验家庭 · 同机共享${navigator.onLine === false ? ' · 离线' : ''}</button></div><main id="main" class="screen ${view.tab === 'focus' ? 'focus-screen' : ''}">${content}${view.role === 'parent' && view.tab === 'today' ? sharedReflections() : ''}</main>${!['focus', 'participate'].includes(view.tab) ? tabs() : ''}`;
  }
  icons();
}
function navigate(tab) { view.tab = tab; rememberView(); render(); window.scrollTo({ top: 0 }); }
function openDialog(title, subtitle, body) {
  returnFocus = document.activeElement;
  dialogRoot.innerHTML = `<dialog class="sheet"><header><div><h2>${title}</h2><p>${subtitle}</p></div><button class="close-button" data-action="close" aria-label="关闭">${icon('x')}</button></header>${body}</dialog>`;
  const dialog = dialogRoot.querySelector('dialog');
  dialog.addEventListener('close', () => { dialogRoot.innerHTML = ''; returnFocus?.focus(); });
  dialog.showModal(); icons();
}
const close = () => dialogRoot.querySelector('dialog')?.close();
const formEnd = (label = '保存') => `<div class="form-error" role="alert"></div><button class="primary full" type="submit">${label}</button>`;
function addTask() {
  openDialog(view.role === 'parent' ? '提出一个小计划' : '我想做的一小步', view.role === 'parent' ? '先明确第一步，再邀请孩子商量。' : '选一个具体、做得到的小目标。', `<form data-form="add-task"><label>想做什么<input name="title" maxlength="60" placeholder="例如：读几页喜欢的书" required></label><label>第一步是什么<input name="firstStep" maxlength="160" placeholder="例如：选一本书，打开第一页" required></label><div class="form-grid"><label>类型<select name="subject">${['阅读', '数学', '语文', '英语', '生活', '其他'].map(item => `<option>${item}</option>`).join('')}</select></label><label>预计几分钟<input name="minutes" type="number" value="10" min="1" max="60" required></label><label>日期<input name="date" type="date" value="${day()}" min="${day()}" required></label><label>开始时间<input name="time" type="time" value="19:00" required></label></div><label>还有什么想说的<textarea name="note" maxlength="600" placeholder="可以是需要准备的东西，或者给彼此的一句话。"></textarea></label>${formEnd(view.role === 'parent' ? '发出提议，等孩子同意' : '加入我的小计划')}</form>`);
}
const selectOptions = (labels, selected, placeholder = '请选择') => `<option value="">${placeholder}</option>${Object.entries(labels).map(([value, label]) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${label}</option>`).join('')}`;
function dailyDialog() {
  const own = latestDaily(state, view.role, day());
  const student = view.role === 'student';
  openDialog(student ? '说说今天的自己' : '先照顾一下今天的自己', student ? '状态、困难选项与时间偏好会用于双方计划。文字详情可以选择是否分享。' : '你的心情和文字保留在家长界面；支持方式会变成共同方案中的行动。', `<form data-form="daily-entry"><div class="form-grid"><label>今天的心情<select name="mood" required>${selectOptions(student ? moodLabels : parentMoodLabels, own?.mood)}</select></label><label>今天的精力<select name="energy" required>${selectOptions(energyLabels, own?.energy)}</select></label></div><label>${student ? '现在有什么小困难？' : '今天观察到孩子有什么困难？'}<select name="issue" required>${selectOptions(issueLabels, own?.issue)}</select></label><label>${student ? '想记录的问题或发生的事' : '今天希望得到什么帮助？'}<textarea name="problem" maxlength="1000" placeholder="写一件具体的事，也可以先不写。">${esc(own?.problem || '')}</textarea></label>${student ? `<div class="form-grid"><label>我愿意先尝试（分钟）<input type="number" name="minutes" min="1" max="60" value="${own?.minutes || 10}" required></label><label>希望几点开始（可选）<input name="preferredTime" type="time" value="${own?.preferredTime || ''}"></label></div><p class="caption">这是先尝试的一小段，不代表你全部的学习时长。</p><label class="checkbox"><input type="checkbox" name="shareProblem" ${own?.shareProblem ? 'checked' : ''}><span>我愿意把上面的文字也分享给家长。未勾选时只分享结构化状态与困难选项。</span></label>` : `<label>今天能怎样配合？<select name="support" required>${selectOptions(supportLabels, own?.support)}</select></label>`}<p class="caption">每天可以更新，之前的版本会保留。这是同机体验，不是私密账户系统。</p>${formEnd('保存今天的记录')}</form>`);
}
function generateDialog() {
  const current = latestPlan(state);
  if (current && current.date === day() && ['active', 'review'].includes(current.status)) { selectedPlanId = current.id; navigate('plan'); close(); return; }
  const own = latestDaily(state, 'parent', day());
  const lastMessage = [...state.messages].reverse().find(message => message.from === 'parent');
  openDialog('把问题变成今天可以做的事', '结合今天的双方记录和近期回顾，先生成一份可编辑的本地规则方案。', `<form data-form="generate-plan"><label>这次最想先解决什么？<textarea name="question" maxlength="1000" placeholder="例如：孩子总要催才开始，希望先把第一步变容易。">${esc(own?.problem || lastMessage?.content || '')}</textarea></label><div class="plan-source-preview"><p>${latestDaily(state, 'student', day()) ? '✓ 已有孩子今日状态' : '○ 尚未记录孩子表达，可以线下询问或共用屏幕参与'}</p><p>${own ? '✓ 已有家长今日反馈' : '○ 家长今日状态尚未填写，可稍后补充'}</p><p>✓ 结合已记录的任务与近期执行，不凭空推测学习能力</p></div>${formEnd('生成行动方案草稿')}</form>`);
}
function offerPlanDialog(id) {
  const plan = state.actionPlans.find(item => item.id === id);
  const item = plan?.suggestedTask;
  if (!item) throw new Error('请重新生成方案');
  openDialog('核对这一小步的安排', '这次只提出方案，孩子同意后才写入或调整任务。', `<form data-form="offer-plan"><input type="hidden" name="id" value="${id}"><label>这次具体做什么<input name="title" maxlength="60" required value="${esc(item.title)}"></label><label>可以开始的第一步<textarea name="firstStep" maxlength="160" required>${esc(item.firstStep)}</textarea></label><div class="form-grid"><label>日期<input name="date" type="date" value="${item.date}" min="${day()}" required></label><label>开始时间<input name="time" type="time" value="${item.time}" required></label><label>先试几分钟<input name="minutes" type="number" min="1" max="60" value="${item.minutes}" required></label></div>${formEnd('确认提议，交给孩子商量')}</form>`);
}
function helpDialog(id) {
  openDialog('说出来，我们一起想办法', '选好后，这条请求会出现在家长端。', `<form data-form="help"><input type="hidden" name="taskId" value="${esc(id)}"><div class="choice-list">${Object.entries(helpLabels).map(([key, label]) => `<label><input name="reason" type="radio" value="${key}" required><span>${label}</span></label>`).join('')}</div><label>你试过什么，或者想怎么调整？<textarea name="detail" maxlength="400" placeholder="可以只写一句，也可以不写。"></textarea></label>${formEnd('告诉家长我需要什么')}</form>`);
}
function assistedEntryDialog(kind = '') {
  if (!kind) {
    openDialog('这次信息来自哪里？', '孩子的表达与家长的观察分别保存，便于理解方案依据。', `<div class="choice-habits"><button data-action="assisted-kind" data-id="parent_relay">${icon('message-circle')}<span><strong>孩子说，我来记</strong><small>刚刚听过孩子表达，按孩子的意思填写。</small></span>${icon('chevron-right')}</button><button data-action="assisted-kind" data-id="parent_observation">${icon('eye')}<span><strong>先记下我的观察</strong><small>孩子不在身边或还没表达，不代填他的心情。</small></span>${icon('chevron-right')}</button></div>`);
    return;
  }
  const observing = kind === 'parent_observation';
  openDialog(observing ? '先记录一件观察到的事' : '按孩子的表达，帮忙记录', observing ? '这份记录不会被标记为孩子自述，也不会覆盖孩子已有反馈。' : '与孩子一起完成即可，不需要孩子自己的手机。', `<form data-form="assisted-checkin"><input type="hidden" name="sourceKind" value="${kind}">${!observing ? `<div class="form-grid"><label>孩子表达的状态<select name="mood" required>${selectOptions(moodLabels, '')}</select></label><label>孩子表达的精力<select name="energy" required>${selectOptions(energyLabels, '')}</select></label></div>` : ''}<label>${observing ? '我观察到的情况' : '孩子提到的困难'}<select name="issue" required>${selectOptions(issueLabels, '')}</select></label><label>${observing ? '具体发生了什么？' : '孩子的原话（可选）'}<textarea name="problem" maxlength="1000" ${observing ? 'required' : ''} placeholder="${observing ? '描述具体事件，不推断孩子的感受或性格。' : '保留孩子的意思，不替孩子总结成标签。'}"></textarea></label>${!observing ? `<div class="form-grid"><label>孩子愿意先试几分钟（可选）<input name="minutes" type="number" min="1" max="60" placeholder="未讨论可留空"></label><label>希望开始的时间（可选）<input name="preferredTime" type="time"></label></div><input type="hidden" name="shareProblem" value="on"><label class="checkbox"><input type="checkbox" name="childConfirmed" required><span>我已听过孩子的表达，并告诉孩子这次记录会用于共同计划。</span></label>` : ''}${formEnd(observing ? '保存为家长观察' : '保存孩子口述记录')}</form>`);
}
function agreementDialog(id, forPlan) {
  const item = forPlan ? state.actionPlans.find(plan => plan.id === id) : task(id);
  openDialog('线下商量后，记录孩子的意见', esc(item.title), `<form data-form="${forPlan ? 'record-plan-agreement' : 'record-task-response'}"><input type="hidden" name="id" value="${id}"><div class="choice-list"><label><input type="radio" name="decision" value="agree" required><span>孩子表示同意，愿意尝试</span></label><label><input type="radio" name="decision" value="adjust"><span>孩子希望先调整一下</span></label></div><label>孩子有什么想法（可选）<textarea name="reason" maxlength="400" placeholder="可以记录想改的时间、范围或支持方式。"></textarea></label><label class="checkbox"><input type="checkbox" name="childConfirmed" required><span>我已向孩子说明安排，并按孩子实际表达的意见记录。这不是系统自动判定孩子同意。</span></label><p class="caption">还没商量好，可以关闭此页，保留待商量状态。</p>${formEnd('保存线下商量结果')}</form>`);
}
function offlineDialog(id) {
  const item = task(id);
  openDialog('记录一次线下尝试', esc(item.title), `<form data-form="offline-session"><input type="hidden" name="id" value="${id}"><label>这次信息来自哪里<select name="sourceKind" required>${selectOptions({ parent_relay: '孩子口述，我来记录', parent_observation: '家长观察，孩子尚未确认' }, '')}</select></label><label>实际进展<select name="outcome" required>${selectOptions({ done: '这件小事已完成', partial: '只尝试了一部分' }, '')}</select></label><label>这次怎样开始<select name="promptedBy" required>${selectOptions({ unknown: '不确定，不作判断', self: '自己开始', parent: '家长提醒后开始', app: '看到 App 后开始' }, 'unknown')}</select></label><label>估计用时（分钟，可留空）<input type="number" name="minutes" min="0" max="240" placeholder="不是自动测量"></label><label>发生了什么，哪个方法有用？<textarea name="reflection" maxlength="500" required></textarea></label><label class="checkbox"><input type="checkbox" name="checked"><span>确认结束前做过一次检查</span></label><label class="checkbox"><input type="checkbox" name="childConfirmed"><span>若选择孩子口述，我确认已经听过孩子表达；仅观察到时请选择“家长观察”。</span></label><p class="caption">这是一份共享的线下执行记录。观察记录不会计入孩子自述的自主开始比例；未知用时会保留为空。</p>${formEnd('保存这次线下尝试')}</form>`);
}
function childFeedbackDialog(id) {
  openDialog('听孩子说，再记录感受', '这次是家长转述。孩子暂时不想回答时，可以先保留空白。', `<form data-form="record-child-feedback"><input type="hidden" name="id" value="${id}"><label>孩子觉得这次的方法<select name="rating" required>${selectOptions({ helpful: '有帮助', same: '暂时差不多', hard: '还是有些难' }, '')}</select></label><label>孩子的原话<textarea name="note" maxlength="600" required></textarea></label><label class="checkbox"><input type="checkbox" name="childConfirmed" required><span>我按孩子实际说的意思记录，孩子知道会用于共同回顾。</span></label>${formEnd('保存孩子口述回顾')}</form>`);
}
function chatDialog() {
  const messages = state.messages.filter(message => message.from === view.role || message.to === view.role).slice(-10);
  openDialog('问问小树', '本地规则提示 · 家长问答不显示在学生界面', `<div class="mini-chat">${messages.length ? messages.map(message => `<div class="bubble ${message.from === view.role ? 'mine' : ''}">${esc(message.content)}</div>`).join('') : '<p class="quiet">可以说说：“我不知道先做什么”或“孩子不想开始，怎么聊一聊？”</p>'}</div><form data-form="message"><label>想聊什么？<textarea name="content" required maxlength="1000" placeholder="说一件具体发生的事…"></textarea></label>${formEnd('和小树说一说')}</form>${view.role === 'parent' ? '<button class="secondary full" data-action="generate-plan">把问题变成可执行方案</button>' : ''}`);
}
function download(data, name) {
  const url = URL.createObjectURL(new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = name; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1500);
}
function installDialog() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  openDialog(standalone ? '小树已经在你的主屏幕上' : '把小树放到 iPhone 主屏幕', standalone ? '下次从主屏幕图标就能打开。' : '用 Safari 打开这个地址，再按下面的步骤操作。', `<div class="install-steps"><div><span>1</span><p>点 Safari 的<strong>分享</strong>按钮${icon('share')}</p></div><div><span>2</span><p>选择<strong>添加到主屏幕</strong></p></div><div><span>3</span><p>如有<strong>“作为网页 App 打开”</strong>选项，请开启，然后点添加。</p></div></div><div class="install-address">https://shaokun91.github.io/littletree-agent/app/</div><p class="caption">这是可独立打开的主屏幕 Web App，不是 App Store 安装包。首次联网载入并缓存完成后可离线使用。浏览器数据与主屏幕 App 是否共享由 iOS 决定；首版没有云同步。</p>${installPrompt ? '<button class="primary full" data-action="native-install">安装小树</button>' : '<button class="primary full" data-action="close">我知道了</button>'}`);
}
document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button || button.disabled) return;
  const { action, id } = button.dataset;
  try {
    if (action === 'role') { view = { role: id, tab: 'today' }; rememberView(); close(); render(); window.scrollTo(0, 0); }
    else if (action === 'switch-role') openDialog('换一个视角看看', '两种角色共用本机数据；这是体验切换，不是账号认证。', `<div class="role-options"><button class="role-card student" data-action="role" data-id="student">${icon('backpack')}<span><strong>学生端</strong><small>我来选择下一小步</small></span>${icon('arrow-right')}</button><button class="role-card parent" data-action="role" data-id="parent">${icon('heart-handshake')}<span><strong>家长端</strong><small>了解情况，恰好支持</small></span>${icon('arrow-right')}</button></div>`);
    else if (action === 'tab') navigate(id);
    else if (action === 'close') close();
    else if (action === 'add-task') addTask();
    else if (action === 'devices') navigate('devices');
    else if (action === 'child-handoff') { handoff = { step: 0, mood: '', energy: '', issue: '', saved: false }; close(); navigate('participate'); }
    else if (action === 'handoff-answer') { const fields = ['mood', 'energy', 'issue']; if (button.dataset.field !== fields[handoff.step]) return; handoff[button.dataset.field] = id; handoff.step++; render(); window.scrollTo(0, 0); }
    else if (action === 'handoff-save') { saveAction({ type: 'assisted-checkin', sourceKind: 'child_shared', childConfirmed: true, mood: handoff.mood, energy: handoff.energy, issue: handoff.issue, shareProblem: true }); handoff.saved = true; render(); }
    else if (action === 'handoff-return') { handoff = { step: 0, mood: '', energy: '', issue: '', saved: false }; navigate('today'); }
    else if (action === 'assisted-entry') assistedEntryDialog();
    else if (action === 'assisted-kind') assistedEntryDialog(id);
    else if (action === 'record-task-response') agreementDialog(id, false);
    else if (action === 'record-plan-agreement') agreementDialog(id, true);
    else if (action === 'offline-session') offlineDialog(id);
    else if (action === 'record-child-feedback') childFeedbackDialog(id);
    else if (action === 'daily-entry') dailyDialog();
    else if (action === 'daily-history') { journalScope = 'self'; navigate('journal'); }
    else if (action === 'journal-scope') { journalScope = id; render(); }
    else if (action === 'generate-plan') generateDialog();
    else if (action === 'show-plan') { selectedPlanId = id; navigate('plan'); }
    else if (action === 'offer-plan') offerPlanDialog(id);
    else if (action === 'accept-plan') { saveAction({ type: 'accept-plan', id }); toast('已共同确认，方案已经落实到任务中'); }
    else if (action === 'decline-plan') openDialog('怎么调整会更适合你？', '你的意见会给家长看到，原任务不会被修改。', `<form data-form="decline-plan"><input type="hidden" name="id" value="${id}"><label>我的想法<textarea name="reason" maxlength="400" placeholder="可以说说时间、任务范围或支持方式哪里不合适。"></textarea></label>${formEnd('先调整，再决定')}</form>`);
    else if (action === 'parent-plan-step') saveAction({ type: 'parent-plan-step', id, index: button.dataset.index });
    else if (action === 'plan-feedback') {
      const plan = state.actionPlans.find(item => item.id === id);
      const feedback = plan.feedback[view.role];
      openDialog('试过之后，再一起调整', '记录方案是否合适，不评价孩子好不好。', `<form data-form="plan-feedback"><input type="hidden" name="id" value="${id}"><label>这次的方法<select name="rating" required>${selectOptions({ helpful: '有帮助', same: '暂时差不多', hard: '还是有些难' }, feedback?.rating)}</select></label><label>具体哪里有帮助，或想改什么？<textarea name="note" maxlength="600" required>${esc(feedback?.note || '')}</textarea></label>${view.role === 'student' ? `<label class="checkbox"><input name="share" type="checkbox" ${feedback?.share ? 'checked' : ''}><span>文字也分享给家长；选择的感受会用于共同调整。</span></label>` : ''}${formEnd('保存我的方案回顾')}</form>`);
    }
    else if (action === 'cancel-plan') openDialog('暂停这份试行方案？', '未开始的新任务会移除；由已有任务调整的安排会恢复原样。已经发生的记录保留。', `<button class="primary full" data-action="cancel-plan-confirm" data-id="${id}">确认暂停方案</button>`);
    else if (action === 'cancel-plan-confirm') { saveAction({ type: 'cancel-plan', id }); close(); navigate('today'); }
    else if (action === 'mood') { saveAction({ type: 'checkin', mood: id }); toast('记下了，家长也能看到你的状态'); }
    else if (action === 'start') {
      if (activeSession(state)) return navigate('focus');
      openDialog('准备好迈出第一步了吗？', esc(task(id).firstStep), `<form data-form="start"><input type="hidden" name="id" value="${id}"><fieldset><legend>这次是什么帮助你开始的？</legend><div class="choice-list"><label><input type="radio" name="promptedBy" value="self" required><span>我自己想开始</span></label><label><input type="radio" name="promptedBy" value="app"><span>看到 App 里的计划</span></label><label><input type="radio" name="promptedBy" value="parent"><span>家长提醒了我</span></label></div></fieldset><p class="caption">没有更好的答案，真实记录就好。锁屏后不会响铃；离开前可以暂停。</p>${formEnd('开始这一小步')}</form>`);
    } else if (action === 'focus') navigate('focus');
    else if (action === 'pause' || action === 'resume') saveAction({ type: action });
    else if (action === 'finish') openDialog('留下一点今天的发现', '做到哪一步都可以记录，未完成的任务下次还能继续。', `<form data-form="finish"><div class="choice-list"><label><input type="radio" name="outcome" value="done" required><span>这件小事做完了</span></label><label><input type="radio" name="outcome" value="partial"><span>做了一部分，今天先到这里</span></label></div><label>哪个方法帮到了你，或哪里还卡住？<textarea name="reflection" required maxlength="500" placeholder="例如：先把题目读给自己听，就更清楚了。"></textarea></label><label class="checkbox"><input type="checkbox" name="checked"><span>结束前，我做过一次检查</span></label>${formEnd('保存这次小回顾')}</form>`);
    else if (action === 'help') helpDialog(id);
    else if (action === 'task-proposal') openDialog('家长想和你商量', esc(task(id).title), `<p class="sheet-copy">${esc(task(id).date)} ${esc(task(id).time)} · ${task(id).minutes} 分钟<br>第一步：${esc(task(id).firstStep)}</p><div class="two-actions"><button class="secondary" data-action="decline-task" data-id="${id}">想再商量</button><button class="primary" data-action="accept-task" data-id="${id}">我同意</button></div>`);
    else if (action === 'accept-task') { saveAction({ type: 'accept-task', id }); close(); toast('这是我们共同的约定了'); }
    else if (action === 'decline-task') openDialog('怎样调整会更合适？', '你的意见会展示给家长。', `<form data-form="decline-task"><input type="hidden" name="id" value="${id}"><label>想和家长说什么<textarea name="reason" maxlength="300" placeholder="例如：这一天有点忙，想换个时间。"></textarea></label>${formEnd('发回去，再商量')}</form>`);
    else if (action === 'archive') openDialog('移除这项安排？', '原有执行记录仍保留，移除不会代替孩子结束计时。', `<button class="primary full" data-action="archive-confirm" data-id="${id}">确认移除</button>`);
    else if (action === 'archive-confirm') { saveAction({ type: 'archive-task', id }); close(); toast('已移除这项安排'); }
    else if (action === 'respond-help') openDialog('先回应孩子的需要', `孩子选择了「${helpLabels[state.support.find(item => item.id === id).reason]}」`, `<form data-form="respond-help"><input type="hidden" name="id" value="${id}"><label>可以怎样一起解决？<textarea name="response" required maxlength="500" placeholder="例如：可以先休息，我们一会儿一起看你卡住的那一步。"></textarea></label>${formEnd('让孩子看到我的回应')}</form>`);
    else if (action === 'show-reply') openDialog('家长回应你了', esc(task(state.support.find(item => item.id === id).taskId)?.title || '你的求助'), `<blockquote class="reply-quote">${esc(state.support.find(item => item.id === id).response)}</blockquote><button class="primary full" data-action="resolve-help" data-id="${id}">我收到啦</button>`);
    else if (action === 'resolve-help') { saveAction({ type: 'resolve-help', id }); close(); }
    else if (action === 'parent-coach') navigate('coach');
    else if (action === 'habit-select') openDialog('下一个习惯，一起商量', '一次专注一个目标；发出后需要孩子同意。', `<div class="choice-habits">${habits.map(item => `<button data-action="propose-habit" data-id="${item.id}" ${item.id === state.habit.id ? 'disabled' : ''}>${icon(item.icon)}<span><strong>${item.title}</strong><small>${item.description}</small></span>${item.id === state.habit.id ? '当前目标' : icon('arrow-right')}</button>`).join('')}</div>`);
    else if (action === 'propose-habit') { saveAction({ type: 'propose-habit', id }); close(); toast('已提议，等孩子同意'); }
    else if (action === 'accept-habit' || action === 'decline-habit') { saveAction({ type: action }); toast(action === 'accept-habit' ? '新的共同目标，慢慢来' : '继续当前目标也很好'); }
    else if (action === 'parent-note') openDialog('记录具体发生的事', '家长侧观察，不在学生界面展示。', `<form data-form="parent-note"><label>我观察到了什么<textarea name="text" maxlength="1000" required placeholder="描述具体事件，先不评价孩子的性格。"></textarea></label>${formEnd('保存观察')}</form>`);
    else if (action === 'daily-review') openDialog('今天想记住什么？', '这段回顾会和家长共享。', `<form data-form="review"><label>想保留的一件事<textarea name="keep" required maxlength="500" placeholder="今天什么方法有用，什么时刻很开心？"></textarea></label><label>下次想调整什么<textarea name="change" maxlength="500" placeholder="也可以写：我想先休息再开始。"></textarea></label>${formEnd('记下我的想法')}</form>`);
    else if (action === 'chat') chatDialog();
    else if (action === 'settings') openDialog('属于我们的小家', '使用昵称即可。修改后会在两个角色中共享。', `<form data-form="settings">${[['name', '家庭昵称', 30], ['child', '孩子昵称', 20], ['parent', '家长称呼', 20], ['grade', '学段', 30], ['agreement', '共同约定', 100]].map(([key, label, max]) => `<label>${label}<input name="${key}" value="${esc(state.family[key])}" maxlength="${max}" required></label>`).join('')}${formEnd('保存家庭约定')}</form>`);
    else if (action === 'install') installDialog();
    else if (action === 'native-install') { installPrompt?.prompt(); installPrompt = null; close(); }
    else if (action === 'update') { updateRequested = true; registration?.waiting?.postMessage('ACTIVATE_UPDATE'); }
    else if (action === 'about') openDialog('两种视角，一份共同的记录', '首版为本机体验；请使用虚构资料。', '<div class="about-copy"><h3>会共享的内容</h3><p>共同计划、开始与结束记录、孩子主动选择的状态、求助与回应、孩子愿意记录的回顾。</p><h3>不同的界面</h3><p>家长观察和家长问答不会显示在学生界面。但本版本可自由切换角色，浏览器存储没有账号级隔离，不适合私密内容。</p><h3>孩子可以怎样参与</h3><p>可在共用设备上选择，或由家长转述口头意见；家长观察单独标注，不当作孩子自述。电话手表尚未连接，设备模式不建立跨设备同步。</p><h3>这版能做到哪里</h3><p>两端只在同一浏览器或主屏幕 App 中共享。不同手机、原网页版和本 App 不自动同步。提示由本地规则生成，没有连接大模型，不作心理诊断。计时不代表真实专注时长，未接入锁屏推送。</p><h3>数据归你管理</h3><p>存储在当前浏览器。家长端可导出或清空；当前没有备份导入。清除浏览器数据可能丢失记录，同域网页可能访问存储。升级 App 不会主动清空记录。</p></div><button class="primary full" data-action="close">我了解了</button>');
    else if (action === 'export') openDialog('导出本机家庭记录', '文件包含双方记录与家长观察，未加密。请妥善保存。', '<button class="primary full" data-action="export-confirm">确认导出 JSON</button>');
    else if (action === 'export-confirm') { download(state, `小树记录-${day()}.json`); close(); }
    else if (action === 'reset' || action === 'recovery-reset') openDialog('清空这份体验记录？', '删除本机 App 的任务、观察、问答和回顾；不影响原网页版或导出文件。', `<form data-form="reset"><label>输入“清空”确认<input name="confirm" placeholder="清空" required></label>${formEnd('清空，重新开始')}</form>`);
    else if (action === 'raw-export') download(localStorage.getItem(STORE_KEY) || '{}', '小树原始记录.json');
  } catch (error) { toast(error.message); }
});
document.addEventListener('submit', event => {
  const form = event.target.closest('[data-form]');
  if (!form) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  const type = form.dataset.form;
  try {
    if (type === 'reset') {
      if (values.confirm !== '清空') throw new Error('请输入“清空”确认');
      const next = createFamily(Date.now(), false);
      localStorage.setItem(STORE_KEY, JSON.stringify(next)); state = next; storageError = ''; view = { role: null, tab: 'today' }; localStorage.removeItem(VIEW_KEY); close(); render(); toast('本机 App 记录已清空，无法在应用内恢复'); return;
    }
    saveAction({ ...values, type, checked: values.checked === 'on', shareProblem: values.shareProblem === 'on', share: values.share === 'on', childConfirmed: values.childConfirmed === 'on' });
    close();
    if (type === 'device-mode') { navigate('today'); toast('参与方式已保存；未建立设备连接'); }
    else if (type === 'assisted-checkin') { navigate('today'); toast(values.sourceKind === 'parent_observation' ? '已单独保存为家长观察' : '已记录孩子口述，并标明来源'); }
    else if (type === 'offline-session') { const related = task(values.id); if (related.planId) { selectedPlanId = related.planId; navigate('plan'); } else render(); toast('已保存线下尝试，请继续分别回顾'); }
    else if (type === 'record-plan-agreement' || type === 'record-child-feedback') { selectedPlanId = values.id; navigate('plan'); toast('已按孩子的口头表达记录'); }
    else if (type === 'generate-plan') { selectedPlanId = latestPlan(state).id; navigate('plan'); toast('草稿已生成，尚未修改任务'); }
    else if (type === 'offer-plan') { navigate('plan'); toast('已发出方案，等孩子一起商量'); }
    else if (type === 'daily-entry') { navigate('today'); toast(view.role === 'student' ? '已记录，按你选择的范围分享' : '已记录，可据此更新行动方案'); }
    else if (type === 'start') navigate('focus');
    else if (type === 'finish') { navigate('growth'); toast('记下了这一次尝试'); }
    else if (type === 'message') chatDialog();
    else toast(type === 'add-task' && view.role === 'parent' ? '已发出提议，等孩子同意' : '已保存，另一角色可以查看共享的部分');
  } catch (error) { form.querySelector('.form-error').textContent = error.message; }
});
setInterval(() => {
  const session = activeSession(state);
  const value = document.querySelector('#timer-value');
  if (!session || !value) return;
  const left = Math.max(0, session.targetSeconds - elapsedSeconds(session));
  value.textContent = clockLabel(left);
  if (left === 0 && session.status === 'running') document.querySelector('#timer-label').textContent = '这段时间到了，可以继续或回顾';
}, 1000);
window.addEventListener('storage', event => {
  if (event.key !== STORE_KEY) return;
  try { state = event.newValue ? validateStored(JSON.parse(event.newValue)) : createFamily(Date.now(), false); if (!dialogRoot.querySelector('dialog')) render(); } catch { toast('其他窗口的数据格式异常，暂不覆盖当前画面'); }
});
window.addEventListener('online', () => { if (!dialogRoot.querySelector('dialog')) render(); });
window.addEventListener('offline', () => { if (!dialogRoot.querySelector('dialog')) render(); });
window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(value => {
    registration = value;
    updateAvailable = Boolean(value.waiting);
    value.addEventListener('updatefound', () => value.installing?.addEventListener('statechange', () => {
      if (value.waiting && navigator.serviceWorker.controller) { updateAvailable = true; toast('有新版本，可在“我的”中更新'); }
    }));
  }).catch(() => toast('本次离线缓存未就绪，请联网使用后再试'));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (updateRequested) location.reload(); });
}
render();
