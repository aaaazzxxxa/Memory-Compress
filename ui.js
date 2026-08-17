// ui.js — 패널 렌더링, 탭, 인터랙션, 테마

import { settings, chatStore, chatKey, save, uid, exportBackup, importBackup, resetAll } from './storage.js';
import { runCompress, generatePrompt } from './compress.js';
import { applyInjection } from './inject.js';
import { addToChatLorebook } from './lorebook.js';

const ROLE_NAMES = ['system', 'user', 'assistant'];

function esc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function notify(type, msg) {
    if (window.toastr) toastr[type](msg, '메모리 압축');
    else console.log(`[memory-compress] ${type}: ${msg}`);
}

// ---------- 패널 HTML ----------

function panelHtml() {
    return `
<div id="mcx_root" class="mcx" data-mcx-theme="light">
  <div class="inline-drawer">
    <div class="inline-drawer-toggle inline-drawer-header">
      <b>메모리 압축</b>
      <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
    </div>
    <div class="inline-drawer-content">
      <div class="mcx-card">

        <div class="mcx-tabbar">
          <button class="mcx-tab active" data-tab="settings">설정</button>
          <button class="mcx-tab" data-tab="prompts">프롬프트</button>
          <button class="mcx-tab" data-tab="summaries">요약 목록</button>
        </div>

        <!-- ===== 설정 탭 ===== -->
        <div class="mcx-pane" data-pane="settings">
          <p class="mcx-label">압축 실행</p>

          <label class="mcx-row">
            <input type="radio" name="mcx_range" value="range" />
            메시지 번호
            <input type="number" id="mcx_from" class="mcx-num" min="0" />
            <span class="mcx-dim">~</span>
            <input type="number" id="mcx_to" class="mcx-num" min="0" />
          </label>
          <label class="mcx-row">
            <input type="radio" name="mcx_range" value="last" />
            마지막
            <input type="number" id="mcx_lastn" class="mcx-num" min="1" /> 개
          </label>
          <label class="mcx-row">
            <input type="radio" name="mcx_range" value="all" />
            전체 채팅
          </label>

          <div class="mcx-grid2">
            <div>
              <span class="mcx-sublabel">프롬프트</span>
              <select id="mcx_prompt_select" class="mcx-select"></select>
            </div>
            <div>
              <span class="mcx-sublabel">연결 프로필</span>
              <select id="mcx_profile_select" class="mcx-select"></select>
            </div>
          </div>

          <label class="mcx-row">
            <input type="checkbox" id="mcx_auto_lorebook" />
            압축 완료 시 로어북에도 바로 추가
          </label>

          <button id="mcx_run" class="mcx-btn mcx-btn-wide">압축</button>
          <p id="mcx_run_msg" class="mcx-msg"></p>

          <hr class="mcx-hr" />

          <p class="mcx-label">주입 설정</p>
          <div class="mcx-row">
            <label class="mcx-inline">깊이
              <input type="number" id="mcx_depth" class="mcx-num" min="0" />
            </label>
            <label class="mcx-inline">Role
              <select id="mcx_role" class="mcx-select mcx-select-sm">
                <option value="0">system</option>
                <option value="1">user</option>
                <option value="2">assistant</option>
              </select>
            </label>
          </div>

          <hr class="mcx-hr" />

          <p class="mcx-label">테마</p>
          <div class="mcx-row" id="mcx_theme_picker">
            <button class="mcx-btn mcx-btn-seg" data-theme="light">라이트</button>
            <button class="mcx-btn mcx-btn-seg" data-theme="dark">다크</button>
            <button class="mcx-btn mcx-btn-seg" data-theme="auto">ST 따라가기</button>
          </div>

          <hr class="mcx-hr" />

          <p class="mcx-label">백업</p>
          <div class="mcx-row">
            <button id="mcx_export" class="mcx-btn mcx-btn-half">내보내기</button>
            <button id="mcx_import" class="mcx-btn mcx-btn-half">불러오기</button>
            <input type="file" id="mcx_import_file" accept=".json" style="display:none" />
          </div>
          <div id="mcx_import_mode" class="mcx-box" style="display:none">
            <p class="mcx-msg" id="mcx_import_filename"></p>
            <label class="mcx-row mcx-row-top">
              <input type="radio" name="mcx_importmode" value="merge" checked />
              <span><b>병합</b> — 기존 것 유지, 백업에만 있는 것 추가</span>
            </label>
            <label class="mcx-row mcx-row-top">
              <input type="radio" name="mcx_importmode" value="overwrite" />
              <span><b>덮어쓰기</b> — 현재 데이터 전부 백업으로 교체</span>
            </label>
            <div class="mcx-row">
              <button id="mcx_import_cancel" class="mcx-btn mcx-btn-half">취소</button>
              <button id="mcx_import_apply" class="mcx-btn mcx-btn-half">적용</button>
            </div>
          </div>
          <p class="mcx-hint">프롬프트 세트 + 전체 채팅 요약을 JSON 파일 하나로</p>

          <hr class="mcx-hr" />

          <button id="mcx_reset" class="mcx-btn mcx-btn-wide mcx-danger">전체 리셋</button>
          <div id="mcx_reset_confirm" class="mcx-box mcx-box-danger" style="display:none">
            <p class="mcx-msg mcx-danger-text">모든 프롬프트와 모든 채팅의 요약이 삭제됩니다. 되돌릴 수 없습니다.</p>
            <div class="mcx-row">
              <button id="mcx_reset_cancel" class="mcx-btn mcx-btn-half">취소</button>
              <button id="mcx_reset_confirm_btn" class="mcx-btn mcx-btn-half mcx-danger">삭제 확정</button>
            </div>
          </div>
        </div>

        <!-- ===== 프롬프트 탭 ===== -->
        <div class="mcx-pane" data-pane="prompts" style="display:none">
          <div class="mcx-box mcx-box-accent">
            <p class="mcx-label mcx-accent-text">AI로 프롬프트 만들기</p>
            <textarea id="mcx_gen_input" class="mcx-textarea" rows="4"
              placeholder="원하는 조건을 적어줘&#10;1. 간결 요약&#10;2. 주요 대사 포함&#10;3. 농담은 사실 취급 금지"></textarea>
            <p id="mcx_gen_err" class="mcx-msg mcx-danger-text" style="display:none">조건을 먼저 적어줘</p>
            <div class="mcx-row">
              <select id="mcx_gen_profile" class="mcx-select"></select>
              <button id="mcx_gen_run" class="mcx-btn">생성</button>
            </div>
            <div id="mcx_gen_result" class="mcx-box" style="display:none">
              <pre id="mcx_gen_text" class="mcx-pre"></pre>
              <div class="mcx-row">
                <button id="mcx_gen_save" class="mcx-btn">이대로 저장</button>
                <button id="mcx_gen_retry" class="mcx-btn">다시 생성</button>
              </div>
            </div>
          </div>

          <div class="mcx-row mcx-row-spread">
            <span class="mcx-label" style="margin:0">저장된 프롬프트 <span class="mcx-dim" id="mcx_prompt_count"></span></span>
            <button id="mcx_prompt_new" class="mcx-btn mcx-btn-sm">직접 작성</button>
          </div>
          <div id="mcx_prompt_list"></div>
        </div>

        <!-- ===== 요약 목록 탭 ===== -->
        <div class="mcx-pane" data-pane="summaries" style="display:none">
          <p class="mcx-label">요약 목록 <span class="mcx-dim" id="mcx_summary_count"></span></p>
          <div id="mcx_summary_list"></div>
        </div>

      </div>
    </div>
  </div>
</div>`;
}

// ---------- 렌더링 ----------

function renderPromptList() {
    const s = settings();
    const $list = $('#mcx_prompt_list').empty();
    $('#mcx_prompt_count').text(`(전역 · ${s.prompts.length}개)`);

    if (s.prompts.length === 0) {
        $list.append('<p class="mcx-hint">아직 프롬프트가 없음. 위에서 생성하거나 직접 작성.</p>');
    }

    for (const p of s.prompts) {
        const $item = $(`
            <div class="mcx-item" data-id="${esc(p.id)}">
              <div class="mcx-item-head">
                <span class="mcx-item-title"></span>
                <span class="mcx-item-actions">
                  <button class="mcx-icon-btn mcx-p-edit" title="편집">✎</button>
                  <button class="mcx-icon-btn mcx-p-copy" title="복제">⧉</button>
                  <button class="mcx-icon-btn mcx-p-del" title="삭제">🗑</button>
                </span>
              </div>
              <div class="mcx-item-editor" style="display:none">
                <input type="text" class="mcx-input mcx-p-name" placeholder="프롬프트 이름" />
                <textarea class="mcx-textarea mcx-p-text" rows="5"></textarea>
                <div class="mcx-row">
                  <button class="mcx-btn mcx-btn-sm mcx-p-save">저장</button>
                  <button class="mcx-btn mcx-btn-sm mcx-p-cancel">취소</button>
                </div>
              </div>
            </div>`);
        $item.find('.mcx-item-title').text(p.name);
        $item.find('.mcx-p-name').val(p.name);
        $item.find('.mcx-p-text').val(p.text);
        $list.append($item);
    }
    refreshPromptSelect();
}

function refreshPromptSelect() {
    const s = settings();
    const $sel = $('#mcx_prompt_select').empty();
    if (s.prompts.length === 0) {
        $sel.append('<option value="">(프롬프트 없음)</option>');
        return;
    }
    for (const p of s.prompts) {
        $sel.append($('<option>').val(p.id).text(p.name));
    }
}

function refreshProfileSelects() {
    const profiles = SillyTavern.getContext().extensionSettings?.connectionManager?.profiles ?? [];
    for (const id of ['#mcx_profile_select', '#mcx_gen_profile']) {
        const $sel = $(id).empty();
        $sel.append('<option value="">(현재 활성)</option>');
        for (const p of profiles) {
            $sel.append($('<option>').val(p.id).text(p.name || p.id));
        }
    }
    const s = settings();
    $('#mcx_profile_select').val(s.profileId ?? '');
    $('#mcx_gen_profile').val(s.genProfileId ?? '');
}

function renderSummaries() {
    const store = chatStore();
    const $list = $('#mcx_summary_list').empty();
    $('#mcx_summary_count').text(`(이 채팅만 · ${store.summaries.length}개)`);

    if (store.summaries.length === 0) {
        $list.append('<p class="mcx-hint">이 채팅에 저장된 요약이 없음. 설정 탭에서 압축 실행.</p>');
        return;
    }

    for (const item of store.summaries) {
        const $el = $(`
            <div class="mcx-item" data-id="${esc(item.id)}">
              <div class="mcx-item-head">
                <span class="mcx-item-title"></span>
                <label class="mcx-switch" title="컨텍스트 주입">
                  <input type="checkbox" class="mcx-s-inject" ${item.injected ? 'checked' : ''} />
                  <span class="mcx-switch-track"></span>
                </label>
              </div>
              <p class="mcx-item-preview"></p>
              <div class="mcx-item-editor" style="display:none">
                <textarea class="mcx-textarea mcx-s-text" rows="6"></textarea>
                <div class="mcx-row">
                  <button class="mcx-btn mcx-btn-sm mcx-s-save">저장</button>
                  <button class="mcx-btn mcx-btn-sm mcx-s-cancel">취소</button>
                </div>
              </div>
              <div class="mcx-row">
                <button class="mcx-btn mcx-btn-sm mcx-s-lorebook">로어북에 추가</button>
                <button class="mcx-btn mcx-btn-sm mcx-s-edit">편집</button>
                <button class="mcx-btn mcx-btn-sm mcx-s-del">삭제</button>
              </div>
            </div>`);
        $el.find('.mcx-item-title').text(`${item.title} · ${item.date}`);
        const preview = item.text.length > 120 ? item.text.slice(0, 120) + '…' : item.text;
        $el.find('.mcx-item-preview').text(preview);
        $el.find('.mcx-s-text').val(item.text);
        $list.append($el);
    }
}

// ---------- 테마 ----------

function stBackgroundIsDark() {
    const col = getComputedStyle(document.body).backgroundColor;
    const m = col.match(/\d+(\.\d+)?/g);
    if (!m || m.length < 3) return true;
    const [r, g, b] = m.map(Number);
    return (0.299 * r + 0.587 * g + 0.114 * b) < 128;
}

function applyTheme() {
    const s = settings();
    let mode = s.theme;
    if (mode === 'auto') mode = stBackgroundIsDark() ? 'dark' : 'light';
    $('#mcx_root').attr('data-mcx-theme', mode);
    $('#mcx_theme_picker .mcx-btn-seg').removeClass('active');
    $(`#mcx_theme_picker .mcx-btn-seg[data-theme="${s.theme}"]`).addClass('active');
}

// ---------- 폼 값 동기화 ----------

function loadFormFromSettings() {
    const s = settings();
    $(`input[name="mcx_range"][value="${s.rangeMode}"]`).prop('checked', true);
    $('#mcx_from').val(s.rangeFrom);
    $('#mcx_to').val(s.rangeTo);
    $('#mcx_lastn').val(s.lastN);
    $('#mcx_depth').val(s.depth);
    $('#mcx_role').val(String(s.role));
    $('#mcx_auto_lorebook').prop('checked', !!s.autoLorebook);
}

// ---------- 이벤트 ----------

function bindEvents() {
    const $root = $('#mcx_root');

    // 탭
    $root.on('click', '.mcx-tab', function () {
        const tab = $(this).data('tab');
        $root.find('.mcx-tab').removeClass('active');
        $(this).addClass('active');
        $root.find('.mcx-pane').hide();
        $root.find(`.mcx-pane[data-pane="${tab}"]`).show();
    });

    // 설정 폼 저장
    $root.on('change', 'input[name="mcx_range"]', function () {
        settings().rangeMode = $(this).val(); save();
    });
    $root.on('change', '#mcx_from', function () { settings().rangeFrom = Number($(this).val()) || 0; save(); });
    $root.on('change', '#mcx_to', function () { settings().rangeTo = Number($(this).val()) || 0; save(); });
    $root.on('change', '#mcx_lastn', function () { settings().lastN = Number($(this).val()) || 30; save(); });
    $root.on('change', '#mcx_auto_lorebook', function () { settings().autoLorebook = $(this).is(':checked'); save(); });
    $root.on('change', '#mcx_prompt_select', function () { /* 선택은 실행 시 읽음 */ });
    $root.on('change', '#mcx_profile_select', function () { settings().profileId = $(this).val(); save(); });
    $root.on('change', '#mcx_gen_profile', function () { settings().genProfileId = $(this).val(); save(); });

    $root.on('change', '#mcx_depth', function () {
        settings().depth = Math.max(0, Number($(this).val()) || 0); save(); applyInjection();
    });
    $root.on('change', '#mcx_role', function () {
        settings().role = Number($(this).val()) || 0; save(); applyInjection();
    });

    // 테마
    $root.on('click', '#mcx_theme_picker .mcx-btn-seg', function () {
        settings().theme = $(this).data('theme'); save(); applyTheme();
    });

    // 압축 실행
    $root.on('click', '#mcx_run', async function () {
        const $btn = $(this), $msg = $('#mcx_run_msg');
        const s = settings();
        $btn.prop('disabled', true);
        $msg.text('압축 중…');
        try {
            const item = await runCompress({
                mode: s.rangeMode,
                from: s.rangeFrom,
                to: s.rangeTo,
                lastN: s.lastN,
                promptId: $('#mcx_prompt_select').val(),
                profileId: s.profileId,
            });
            if (s.autoLorebook) {
                try {
                    await addToChatLorebook(item.title, item.text);
                } catch (e) {
                    notify('warning', `요약은 저장됐지만 로어북 추가 실패: ${e.message}`);
                }
            }
            renderSummaries();
            $msg.text('완료 → 요약 목록 탭에 추가됨');
            notify('success', `${item.title} 압축 완료`);
        } catch (e) {
            $msg.text('');
            notify('error', e.message);
        } finally {
            $btn.prop('disabled', false);
        }
    });

    // 백업 내보내기
    $root.on('click', '#mcx_export', function () {
        const blob = new Blob([exportBackup()], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `memory-compress-backup-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
    });

    // 백업 불러오기
    let pendingImport = null;
    $root.on('click', '#mcx_import', function () { $('#mcx_import_file').trigger('click'); });
    $root.on('change', '#mcx_import_file', function () {
        const file = this.files?.[0];
        this.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            pendingImport = reader.result;
            $('#mcx_import_filename').text(`${file.name} — 어떻게 넣을까?`);
            $('#mcx_import_mode').show();
        };
        reader.readAsText(file);
    });
    $root.on('click', '#mcx_import_cancel', function () {
        pendingImport = null;
        $('#mcx_import_mode').hide();
    });
    $root.on('click', '#mcx_import_apply', function () {
        if (!pendingImport) return;
        const mode = $('input[name="mcx_importmode"]:checked').val();
        try {
            importBackup(pendingImport, mode);
            pendingImport = null;
            $('#mcx_import_mode').hide();
            loadFormFromSettings();
            renderPromptList();
            renderSummaries();
            refreshProfileSelects();
            applyTheme();
            applyInjection();
            notify('success', mode === 'merge' ? '병합 완료' : '덮어쓰기 완료');
        } catch (e) {
            notify('error', e.message);
        }
    });

    // 전체 리셋
    $root.on('click', '#mcx_reset', function () { $('#mcx_reset_confirm').show(); });
    $root.on('click', '#mcx_reset_cancel', function () { $('#mcx_reset_confirm').hide(); });
    $root.on('click', '#mcx_reset_confirm_btn', function () {
        resetAll();
        $('#mcx_reset_confirm').hide();
        loadFormFromSettings();
        renderPromptList();
        renderSummaries();
        applyTheme();
        applyInjection();
        notify('success', '전체 리셋 완료');
    });

    // ---- 프롬프트 탭 ----

    $root.on('input', '#mcx_gen_input', function () { $('#mcx_gen_err').hide(); });

    async function doGenerate() {
        const conditions = String($('#mcx_gen_input').val() ?? '').trim();
        if (!conditions) { $('#mcx_gen_err').show(); return; }
        const $btn = $('#mcx_gen_run').prop('disabled', true).text('생성 중…');
        try {
            const text = await generatePrompt(conditions, settings().genProfileId);
            $('#mcx_gen_text').text(text);
            $('#mcx_gen_result').show();
        } catch (e) {
            notify('error', e.message);
        } finally {
            $btn.prop('disabled', false).text('생성');
        }
    }
    $root.on('click', '#mcx_gen_run', doGenerate);
    $root.on('click', '#mcx_gen_retry', doGenerate);

    $root.on('click', '#mcx_gen_save', function () {
        const text = $('#mcx_gen_text').text().trim();
        if (!text) return;
        const s = settings();
        s.prompts.push({ id: uid(), name: `생성 프롬프트 ${s.prompts.length + 1}`, text });
        save();
        $('#mcx_gen_result').hide();
        renderPromptList();
        notify('success', '저장됨 — 목록에서 이름 바꿔서 쓰면 됨');
    });

    $root.on('click', '#mcx_prompt_new', function () {
        const s = settings();
        s.prompts.push({ id: uid(), name: `새 프롬프트 ${s.prompts.length + 1}`, text: '' });
        save();
        renderPromptList();
        const $last = $('#mcx_prompt_list .mcx-item').last();
        $last.find('.mcx-item-editor').show();
    });

    $root.on('click', '.mcx-p-edit', function () {
        $(this).closest('.mcx-item').find('.mcx-item-editor').toggle();
    });
    $root.on('click', '.mcx-p-cancel', function () {
        $(this).closest('.mcx-item-editor').hide();
    });
    $root.on('click', '.mcx-p-save', function () {
        const $item = $(this).closest('.mcx-item');
        const id = $item.data('id');
        const p = settings().prompts.find(x => x.id === id);
        if (!p) return;
        p.name = String($item.find('.mcx-p-name').val() ?? '').trim() || p.name;
        p.text = String($item.find('.mcx-p-text').val() ?? '');
        save();
        renderPromptList();
    });
    $root.on('click', '.mcx-p-copy', function () {
        const id = $(this).closest('.mcx-item').data('id');
        const s = settings();
        const p = s.prompts.find(x => x.id === id);
        if (!p) return;
        s.prompts.push({ id: uid(), name: `${p.name} (복사)`, text: p.text });
        save();
        renderPromptList();
    });
    $root.on('click', '.mcx-p-del', function () {
        const id = $(this).closest('.mcx-item').data('id');
        const s = settings();
        s.prompts = s.prompts.filter(x => x.id !== id);
        save();
        renderPromptList();
    });

    // ---- 요약 목록 탭 ----

    $root.on('change', '.mcx-s-inject', function () {
        const id = $(this).closest('.mcx-item').data('id');
        const item = chatStore().summaries.find(x => x.id === id);
        if (!item) return;
        item.injected = $(this).is(':checked');
        save();
        applyInjection();
    });
    $root.on('click', '.mcx-s-edit', function () {
        $(this).closest('.mcx-item').find('.mcx-item-editor').toggle();
    });
    $root.on('click', '.mcx-s-cancel', function () {
        $(this).closest('.mcx-item-editor').hide();
    });
    $root.on('click', '.mcx-s-save', function () {
        const $item = $(this).closest('.mcx-item');
        const id = $item.data('id');
        const item = chatStore().summaries.find(x => x.id === id);
        if (!item) return;
        item.text = String($item.find('.mcx-s-text').val() ?? '');
        save();
        renderSummaries();
        applyInjection();
    });
    $root.on('click', '.mcx-s-del', function () {
        const id = $(this).closest('.mcx-item').data('id');
        const store = chatStore();
        store.summaries = store.summaries.filter(x => x.id !== id);
        save();
        renderSummaries();
        applyInjection();
    });
    $root.on('click', '.mcx-s-lorebook', async function () {
        const id = $(this).closest('.mcx-item').data('id');
        const item = chatStore().summaries.find(x => x.id === id);
        if (!item) return;
        const $btn = $(this).prop('disabled', true);
        try {
            const book = await addToChatLorebook(item.title, item.text);
            notify('success', `로어북 "${book}"에 추가됨`);
        } catch (e) {
            notify('error', e.message);
        } finally {
            $btn.prop('disabled', false);
        }
    });
}

// ---------- 진입 ----------

export function initUI() {
    $('#extensions_settings2').append(panelHtml());
    bindEvents();
    loadFormFromSettings();
    renderPromptList();
    renderSummaries();
    refreshProfileSelects();
    applyTheme();
}

export function onChatChanged() {
    renderSummaries();
    applyInjection();
}

export { applyTheme, refreshProfileSelects };
