// index.js — 진입점: 초기화, ST 이벤트 연결
// 설치: SillyTavern 확장 메뉴 → Install extension → GitHub 저장소 URL

import { initUI, onChatChanged, applyTheme } from './ui.js';
import { applyInjection } from './inject.js';

jQuery(async () => {
    const { eventSource, event_types } = SillyTavern.getContext();

    initUI();

    // 채팅 전환 시: 그 채팅의 요약만 다시 그리고 주입 재계산
    eventSource.on(event_types.CHAT_CHANGED, () => {
        onChatChanged();
    });

    // 앱 로드 완료 후 주입 1회 적용 + 테마 감지(auto)
    eventSource.on(event_types.APP_READY, () => {
        applyInjection();
        applyTheme();
    });

    // APP_READY를 이미 지나쳤을 수도 있으니 한 번 직접 적용
    applyInjection();

    console.log('[memory-compress] v0.1.0 loaded');
});
