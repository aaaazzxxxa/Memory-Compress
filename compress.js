// compress.js — 범위 추출, LLM 호출, 압축 실행, 프롬프트 생성기
// 원칙: 사용자 프롬프트를 그대로 사용. 확장이 지시문을 덧붙이지 않고
// 구분선 뒤에 대화 텍스트만 첨부한다.

import { ctx, settings, chatStore, save, uid } from './storage.js';

export function resolveRange(mode, from, to, lastN) {
    const len = ctx().chat.length;
    if (len === 0) return null;
    if (mode === 'all') return [0, len - 1];
    if (mode === 'last') {
        const n = Math.max(1, Number(lastN) || 1);
        return [Math.max(0, len - n), len - 1];
    }
    const a = Math.max(0, Number(from) || 0);
    const b = Math.min(len - 1, Number(to) || 0);
    if (a > b) return null;
    return [a, b];
}

export function buildTranscript(from, to) {
    const chat = ctx().chat;
    const parts = [];
    for (let i = from; i <= to && i < chat.length; i++) {
        const m = chat[i];
        if (!m || m.is_system) continue;
        const text = String(m.mes ?? '').trim();
        if (!text) continue;
        parts.push(`${m.name}: ${text}`);
    }
    return parts.join('\n\n');
}

async function callLLM(promptText, profileId) {
    const c = ctx();
    const s = settings();
    const svc = c.ConnectionManagerRequestService;

    let pid = profileId || '';
    if (!pid) {
        // '' = 현재 활성 프로필
        pid = c.extensionSettings?.connectionManager?.selectedProfile || '';
    }

    if (svc && pid) {
        const res = await svc.sendRequest(pid, promptText, s.maxTokens);
        if (typeof res === 'string') return res;
        if (res?.content !== undefined) {
            return typeof res.content === 'string'
                ? res.content
                : res.content?.map?.(p => p?.text ?? '').join('') ?? '';
        }
        if (Array.isArray(res)) return res.map(p => p?.content ?? p?.text ?? '').join('');
        return String(res ?? '');
    }

    // Connection Manager를 못 쓰는 환경 폴백: 현재 활성 API로 raw 생성
    return await c.generateRaw({ prompt: promptText });
}

export async function runCompress({ mode, from, to, lastN, promptId, profileId }) {
    const s = settings();
    const preset = s.prompts.find(p => p.id === promptId);
    if (!preset) throw new Error('사용할 프롬프트를 먼저 선택');

    const range = resolveRange(mode, from, to, lastN);
    if (!range) throw new Error('범위가 잘못됐거나 채팅이 비어 있음');

    const transcript = buildTranscript(range[0], range[1]);
    if (!transcript) throw new Error('범위 안에 요약할 메시지가 없음');

    const full = `${preset.text}\n\n---\n\n${transcript}`;
    const out = String(await callLLM(full, profileId) ?? '').trim();
    if (!out) throw new Error('모델이 빈 응답을 돌려줌');

    const item = {
        id: uid(),
        title: `#${range[0]}~${range[1]}`,
        date: new Date().toISOString().slice(0, 10),
        range,
        text: out,
        injected: false,
    };
    chatStore().summaries.push(item);
    save();
    return item;
}

// ---- 프롬프트 생성기 ----
// 최소 래핑: 조건은 그대로 전달, "지시문만 출력"만 덧붙임.

export async function generatePrompt(conditions, profileId) {
    const meta =
        '다음 조건에 맞는 요약 지시문을 하나 작성해라. ' +
        '지시문 텍스트만 출력하고 설명, 인사말, 마크다운 제목은 붙이지 마라.\n\n' +
        `조건:\n${conditions}`;
    const out = String(await callLLM(meta, profileId) ?? '').trim();
    if (!out) throw new Error('모델이 빈 응답을 돌려줌');
    return out;
}
