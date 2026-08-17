// inject.js — 토글 켜진 요약을 setExtensionPrompt 자체 슬롯으로 주입
// Author's Note와 독립. 깊이/role은 설정값 사용.
// 내용은 켜진 요약들을 그대로 이어붙일 뿐, 헤더나 지시문을 덧붙이지 않는다.

import { ctx, settings, chatStore } from './storage.js';

const KEY = 'memory_compress';

export function applyInjection() {
    const c = ctx();
    const s = settings();
    const injected = chatStore().summaries.filter(x => x.injected);
    const text = injected.map(x => x.text).join('\n\n');

    const position = c.extension_prompt_types?.IN_CHAT ?? 1;
    const depth = Math.max(0, Number(s.depth) || 0);
    const role = [0, 1, 2].includes(Number(s.role)) ? Number(s.role) : 0;

    c.setExtensionPrompt(KEY, text, position, depth, false, role);
}

export function clearInjection() {
    const c = ctx();
    const position = c.extension_prompt_types?.IN_CHAT ?? 1;
    c.setExtensionPrompt(KEY, '', position, 0, false, 0);
}
