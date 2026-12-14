// Susanny WhatsApp 翻译总结助手
// 功能: 1) 当前对话气泡下加中文译文 2) AI 总结客户需求 3) 生成英阿双语回复+中文对照
// AI 走豆包(火山方舟) API, Key 只存浏览器本地 chrome.storage.local, 不上传任何服务器(除豆包官方接口)
(function () {
if (window.__susannyLoaded) return;
window.__susannyLoaded = true;

const fab = document.createElement('button');
fab.id = 'susanny-fab';
fab.textContent = '翻译总结';
document.body.appendChild(fab);

const panel = document.createElement('div');
panel.id = 'susanny-panel';
panel.style.display = 'none';
panel.innerHTML = `
<header><span>Susanny 翻译总结助手</span><button id="susanny-close">×</button></header>
<div id="susanny-body">
<label>豆包 API Key(只存本机浏览器,总结/回复要用)</label>
<input id="susanny-key" type="password" placeholder="粘贴豆包 Key">
<label>模型 ID</label>
<input id="susanny-model" value="doubao-seed-2-0-lite-260428">
<label>回复语言</label>
<select id="susanny-lang">
<option value="en-ar">英文+阿拉伯语(附中文对照)</option>
<option value="en">只英文(附中文对照)</option>
<option value="ar">只阿拉伯语(附中文对照)</option>
</select>
<label>我要回复的要点(中文写,可空)</label>
<textarea id="susanny-note" rows="3" placeholder="例:问他颜色和总米数,样品免费快递他付"></textarea>
<div class="row"><button class="btn" id="susanny-translate">翻译当前对话</button></div>
<div class="row">
<button class="btn alt" id="susanny-summary">总结客户需求</button>
<button class="btn alt" id="susanny-reply">生成回复</button>
</div>
<div id="susanny-out">打开一个客户对话后点上面的按钮。</div>
<div class="row"><button class="btn" id="susanny-copy">复制结果</button></div>
</div>`;
document.body.appendChild(panel);

const $ = (id) => panel.querySelector(id);
const out = $('#susanny-out');
fab.onclick = () => { panel.style.display = panel.style.display === 'none'? 'flex': 'none';};
$('#susanny-close').onclick = () => { panel.style.display = 'none';};

chrome.storage.local.get(['susannyKey', 'susannyModel'], (v) => {
if (v.susannyKey) $('#susanny-key').value = v.susannyKey;
if (v.susannyModel) $('#susanny-model').value = v.susannyModel;
});
$('#susanny-key').onchange = (e) => chrome.storage.local.set({ susannyKey: e.target.value.trim()});
$('#susanny-model').onchange = (e) => chrome.storage.local.set({ susannyModel: e.target.value.trim()});

function chatBubbles() {
// WhatsApp Web 消息文本节点(多版本兼容)
const nodes = document.querySelectorAll('div[data-pre-plain-text] span.selectable-text, span.selectable-text.copyable-text');
const seen = new Set(); const list = [];
nodes.forEach((n) => {
const t = (n.innerText || '').trim();
if (!t || seen.has(t)) return;
seen.add(t);
const wrap = n.closest('div[data-pre-plain-text]');
const meta = wrap? wrap.getAttribute('data-pre-plain-text'): '';
list.push({ node: n, text: t, meta});
});
return list.slice(-60);
}

async function translateText(text, target) {
// 谷歌翻译免费接口, 失败回退 MyMemory
try {
const u = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=' + target + '&dt=t&q=' + encodeURIComponent(text);
const r = await fetch(u);
const j = await r.json();
return j[0].map((s) => s[0]).join('');
} catch (e) {
const u2 = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text.slice(0, 450)) + '&langpair=autodetect|' + target;
const r2 = await fetch(u2);
const j2 = await r2.json();
return j2.responseData.translatedText;
}
}

$('#susanny-translate').onclick = async () => {
const bubbles = chatBubbles();
if (!bubbles.length) { out.textContent = '没读到对话。先打开一个客户聊天,等消息加载出来再点。'; return;}
out.textContent = '翻译中…共 ' + bubbles.length + ' 条';
let done = 0;
for (const b of bubbles) {
if (/[\u4e00-\u9fff]/.test(b.text) && b.text.length < 200) continue; // 已是中文跳过
try {
const zh = await translateText(b.text, 'zh-CN');
let el = b.node.parentElement.querySelector('.susanny-tr');
if (!el) { el = document.createElement('div'); el.className = 'susanny-tr'; b.node.parentElement.appendChild(el);}
el.textContent = zh;
done++;
} catch (e) { /* 单条失败跳过 */}
}
out.textContent = '已翻译 ' + done + ' 条,译文在每条消息下面。往上翻加载更多消息后可再点一次。';
};

async function askAI(prompt) {
const key = $('#susanny-key').value.trim();
if (!key) throw new Error('先填豆包 API Key');
const r = await fetch('https://ark.cn-beijing.volces.com/api/v3/chat/completions', {
method: 'POST',
headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key},
body: JSON.stringify({
model: $('#susanny-model').value.trim(),
messages: [{ role: 'user', content: prompt}],
temperature: 0.4
})
});
const j = await r.json();
if (!r.ok) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status));
return j.choices[0].message.content;
}

function chatText() {
return chatBubbles().map((b) => (b.meta? b.meta + ' ': '') + b.text).join('\n');
}

$('#susanny-summary').onclick = async () => {
const t = chatText();
if (!t) { out.textContent = '没读到对话。'; return;}
out.textContent = '总结中…';
try {
out.textContent = await askAI(
'你是外贸窗帘工厂的销售助理。读下面 WhatsApp 对话(可能英/阿/中文混杂),用中文总结:\n' +
'1) 客户是谁/哪个国家(对话里有才写,没有写未提及)\n2) 要什么产品:款式/颜色/尺寸/数量/米数\n' +
'3) 价格/运费/样品/交期聊到哪一步\n4) 客户顾虑和风险点\n5) 下一步该问什么(一条)\n\n对话:\n' + t);
} catch (e) { out.textContent = '出错: ' + e.message;}
};

$('#susanny-reply').onclick = async () => {
const t = chatText();
if (!t) { out.textContent = '没读到对话。'; return;}
out.textContent = '生成回复中…';
const lang = $('#susanny-lang').value;
const langText = lang === 'en'? '英文': lang === 'ar'? '阿拉伯语': '英文一版+阿拉伯语一版';
try {
out.textContent = await askAI(
'你是 Susanny 窗帘工厂(中国柯桥,自有缝制加工厂,工厂直供)的销售。读对话,写一条回复客户的消息。\n' +
'硬规矩:对外是我们自己就是工厂,不许写"问工厂/跟工厂核对";不先写最低订购量MOQ,先问颜色与总米数按量算价;' +
'不报具体价格(价格人工确认后另发);样品免费、海外快递客户承担;语气简短专业,不堆客套,不总带客户名字称呼。\n' +
'输出格式:先给' + langText + '正文(可直接复制发送),再空一行给逐句翻译。\n' +
($('#susanny-note').value.trim()? '我要表达的要点:' + $('#susanny-note').value.trim() + '\n': '') +
'\n对话:\n' + t);
} catch (e) { out.textContent = '出错: ' + e.message;}
};

$('#susanny-copy').onclick = async () => {
await navigator.clipboard.writeText(out.textContent);
out.textContent += '\n\n(已复制)';
};
})();
