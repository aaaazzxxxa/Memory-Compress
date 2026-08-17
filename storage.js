// storage.js — 설정/요약 저장, 채팅별 격리, 백업, 리셋
// 프롬프트·설정은 전역(extension_settings), 요약은 chatId 키로 격리 저장.
// 요약도 extension_settings 안에 두는 이유: "전체 백업 한 파일" 기능이
// 다른 채팅의 chat_metadata에 접근할 수 없어서. (스펙 v2에서 chat_metadata였던 부분 — 변경점)

export const MODULE = 'memoryCompress';

const DEFAULTS = {
    prompts: [],          // [{ id, name, text }]
    depth: 4,
    role: 0,              // 0 system / 1 user / 2 assistant
    theme: 'auto',        // 'light' | 'dark' | 'auto'
    autoLorebook: false,
    profileId: '',        // 압축용 연결 프로필 ('' = 현재 활성)
    genProfileId: '',     // 프롬프트 생성용
    maxTokens: 4096,
    rangeMode: 'range',   // 'range' | 'last' | 'all'
    rangeFrom: 0,
    rangeTo: 0,
    lastN: 30,
    chats: {},            // { [chatId]: { summaries: [{ id, title, date, range, text, injected }] } }
};

export function ctx() {
    return SillyTavern.getContext();
}

export function settings() {
    const all = ctx().extensionSettings;
    if (!all[MODULE]) all[MODULE] = structuredClone(DEFAULTS);
    const s = all[MODULE];
    for (const k of Object.keys(DEFAULTS)) {
        if (s[k] === undefined) s[k] = structuredClone(DEFAULTS[k]);
    }
    return s;
}

export function save() {
    ctx().saveSettingsDebounced();
}

export function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function chatKey() {
    return ctx().getCurrentChatId() ?? '__no_chat__';
}

export function chatStore() {
    const s = settings();
    const key = chatKey();
    if (!s.chats[key]) s.chats[key] = { summaries: [] };
    return s.chats[key];
}

// ---- 백업 ----

export function exportBackup() {
    const s = settings();
    return JSON.stringify({
        type: 'memory-compress-backup',
        version: 1,
        exportedAt: new Date().toISOString(),
        data: {
            prompts: s.prompts,
            depth: s.depth,
            role: s.role,
            theme: s.theme,
            autoLorebook: s.autoLorebook,
            maxTokens: s.maxTokens,
            chats: s.chats,
        },
    }, null, 2);
}

export function importBackup(json, mode) {
    let parsed;
    try {
        parsed = JSON.parse(json);
    } catch {
        throw new Error('JSON 파싱 실패 — 백업 파일이 맞는지 확인');
    }
    if (parsed?.type !== 'memory-compress-backup' || !parsed?.data) {
        throw new Error('이 확장의 백업 파일이 아님');
    }
    const b = parsed.data;
    const s = settings();

    if (mode === 'overwrite') {
        s.prompts = b.prompts ?? [];
        s.chats = b.chats ?? {};
        if (b.depth !== undefined) s.depth = b.depth;
        if (b.role !== undefined) s.role = b.role;
        if (b.theme !== undefined) s.theme = b.theme;
        if (b.autoLorebook !== undefined) s.autoLorebook = b.autoLorebook;
        if (b.maxTokens !== undefined) s.maxTokens = b.maxTokens;
    } else {
        // merge: 기존 유지, 백업에만 있는 것 추가 (겹치면 기존 우선)
        const names = new Set(s.prompts.map(p => p.name));
        for (const p of (b.prompts ?? [])) {
            if (!names.has(p.name)) s.prompts.push(p);
        }
        for (const [key, store] of Object.entries(b.chats ?? {})) {
            if (!s.chats[key]) {
                s.chats[key] = store;
            } else {
                const ids = new Set(s.chats[key].summaries.map(x => x.id));
                for (const item of (store.summaries ?? [])) {
                    if (!ids.has(item.id)) s.chats[key].summaries.push(item);
                }
            }
        }
    }
    save();
}

export function resetAll() {
    ctx().extensionSettings[MODULE] = structuredClone(DEFAULTS);
    save();
}
