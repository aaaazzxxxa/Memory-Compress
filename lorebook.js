// lorebook.js — 요약을 채팅 전용 로어북(World Info)에 항목으로 추가
// /getchatbook 으로 채팅 바인딩 로어북 이름을 얻고(없으면 ST가 생성),
// world-info 모듈로 직접 항목을 만든다. 요약 격리 원칙과 맞게 채팅 전용 북 사용.

import { loadWorldInfo, saveWorldInfo, createWorldInfoEntry } from '../../../world-info.js';
import { ctx } from './storage.js';

export async function addToChatLorebook(title, content) {
    const c = ctx();

    const res = await c.executeSlashCommandsWithOptions('/getchatbook');
    const bookName = String(res?.pipe ?? '').trim();
    if (!bookName) throw new Error('채팅 로어북 이름을 가져오지 못함');

    const data = await loadWorldInfo(bookName);
    if (!data) throw new Error(`로어북 로드 실패: ${bookName}`);

    const entry = createWorldInfoEntry(bookName, data);
    entry.comment = title;
    entry.key = [title];
    entry.constant = true; // 항상 주입(파란 원). 패널 주입 토글과 중복되지 않게 주의.
    entry.content = content;

    await saveWorldInfo(bookName, data, true);
    return bookName;
}
